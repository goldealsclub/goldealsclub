import { PNG } from "pngjs";

const DEFAULT_DISTANCE = 42;

export const CUTOUT_LIMITS = Object.freeze({
  minTransparentRatio: 0.08,
  minOpaqueRatio: 0.02,
  maxSemiTransparentRatio: 0.01,
  maxOpaqueBorderRatio: 0,
});

/**
 * Ajoute une marge blanche opaque autour de l'image.
 * wsrv.nl ignore désormais le paramètre `pad` (constaté le 06/10/2026) : sans cette
 * marge locale, les visuels dont le produit touche le cadre sont tous rejetés
 * ("cadre résiduel détecté") et la vidéo quotidienne échoue.
 */
export function padStudioMargin(buf, margin = 60) {
  const src = PNG.sync.read(buf);
  const out = new PNG({ width: src.width + margin * 2, height: src.height + margin * 2 });
  out.data.fill(255);
  for (let y = 0; y < src.height; y++) {
    const from = y * src.width * 4;
    src.data.copy(out.data, ((y + margin) * out.width + margin) * 4, from, from + src.width * 4);
  }
  return PNG.sync.write(out);
}

/**
 * Efface les `px` pixels du pourtour (alpha à 0). Le détourage laisse parfois un liseré
 * semi-transparent sur les bords de l'image : invisible sur fond clair, il dessine deux
 * traits verticaux sur le fond noir de la pépite du jour.
 */
export function clearBorder(buf, px = 3) {
  const img = PNG.sync.read(buf);
  const { width, height, data } = img;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (x < px || y < px || x >= width - px || y >= height - px) data[(y * width + x) * 4 + 3] = 0;
    }
  }
  return PNG.sync.write(img);
}

/**
 * Recadre l'image au plus près du produit (pixels d'alpha > seuil), avec une petite marge.
 * Pépite du jour : le produit occupe alors toute la largeur disponible au lieu de flotter
 * au milieu d'un carré transparent.
 */
export function trimToContent(buf, margin = 16, threshold = 8) {
  const img = PNG.sync.read(buf);
  const { width, height, data } = img;
  let x0 = width, y0 = height, x1 = -1, y1 = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * 4 + 3] > threshold) {
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      }
    }
  }
  if (x1 < 0) return buf;
  x0 = Math.max(0, x0 - margin); y0 = Math.max(0, y0 - margin);
  x1 = Math.min(width - 1, x1 + margin); y1 = Math.min(height - 1, y1 + margin);
  const out = new PNG({ width: x1 - x0 + 1, height: y1 - y0 + 1 });
  for (let y = y0; y <= y1; y++) {
    data.copy(out.data, (y - y0) * out.width * 4, (y * width + x0) * 4, (y * width + x1 + 1) * 4);
  }
  return PNG.sync.write(out);
}

/**
 * Retire uniquement le fond clair connecté aux bords du packshot.
 * Les pixels du bord extérieur restent totalement transparents : le feather
 * est calculé contre le produit, jamais contre les limites de l'image.
 */
export function removeConnectedStudioBackground(buf, distanceThreshold = DEFAULT_DISTANCE) {
  const png = PNG.sync.read(buf);
  const { width, height, data } = png;
  const total = width * height;
  const visited = new Uint8Array(total);
  const background = new Uint8Array(total);
  const queue = new Int32Array(total);
  const cornerSize = Math.max(8, Math.min(32, Math.floor(Math.min(width, height) * 0.02)));
  let br = 0;
  let bg = 0;
  let bb = 0;
  let samples = 0;

  for (const [x0, y0] of [[0, 0], [width - cornerSize, 0], [0, height - cornerSize], [width - cornerSize, height - cornerSize]]) {
    for (let y = y0; y < y0 + cornerSize; y++) {
      for (let x = x0; x < x0 + cornerSize; x++) {
        const i = (y * width + x) * 4;
        br += data[i];
        bg += data[i + 1];
        bb += data[i + 2];
        samples++;
      }
    }
  }

  br /= samples;
  bg /= samples;
  bb /= samples;
  if ((br + bg + bb) / 3 < 210) {
    throw new Error("fond studio insuffisamment clair");
  }

  const threshold2 = distanceThreshold * distanceThreshold;
  const distance = (pixel) => {
    const i = pixel * 4;
    const dr = data[i] - br;
    const dg = data[i + 1] - bg;
    const db = data[i + 2] - bb;
    return dr * dr + dg * dg + db * db;
  };
  let head = 0;
  let tail = 0;
  const push = (pixel) => {
    if (visited[pixel]) return;
    visited[pixel] = 1;
    if (distance(pixel) <= threshold2) {
      background[pixel] = 1;
      queue[tail++] = pixel;
    }
  };

  for (let x = 0; x < width; x++) {
    push(x);
    push((height - 1) * width + x);
  }
  for (let y = 0; y < height; y++) {
    push(y * width);
    push(y * width + width - 1);
  }
  while (head < tail) {
    const pixel = queue[head++];
    const x = pixel % width;
    const y = Math.floor(pixel / width);
    if (x > 0) push(pixel - 1);
    if (x + 1 < width) push(pixel + 1);
    if (y > 0) push(pixel - width);
    if (y + 1 < height) push(pixel + width);
  }

  for (let pixel = 0; pixel < total; pixel++) {
    if (!background[pixel]) continue;
    const x = pixel % width;
    const y = Math.floor(pixel / width);
    let foregroundNeighbours = 0;
    for (let oy = -1; oy <= 1; oy++) {
      for (let ox = -1; ox <= 1; ox++) {
        if (ox === 0 && oy === 0) continue;
        const nx = x + ox;
        const ny = y + oy;
        if (nx >= 0 && nx < width && ny >= 0 && ny < height && !background[ny * width + nx]) {
          foregroundNeighbours++;
        }
      }
    }
    data[pixel * 4 + 3] = foregroundNeighbours >= 3 ? 150 : foregroundNeighbours > 0 ? 48 : 0;
  }

  return PNG.sync.write(png);
}

export function measureCutout(buf) {
  const png = PNG.sync.read(buf);
  const { width, height, data } = png;
  let transparent = 0;
  let opaque = 0;
  let semiTransparent = 0;
  for (let pixel = 0; pixel < width * height; pixel++) {
    const alpha = data[pixel * 4 + 3];
    if (alpha === 0) transparent++;
    if (alpha >= 250) opaque++;
    if (alpha > 0 && alpha < 250) semiTransparent++;
  }
  let opaqueBorder = 0;
  let borderPixels = 0;
  for (let x = 0; x < width; x++) {
    for (const y of [0, height - 1]) {
      borderPixels++;
      if (data[(y * width + x) * 4 + 3] !== 0) opaqueBorder++;
    }
  }
  for (let y = 1; y < height - 1; y++) {
    for (const x of [0, width - 1]) {
      borderPixels++;
      if (data[(y * width + x) * 4 + 3] !== 0) opaqueBorder++;
    }
  }
  const total = width * height;
  return {
    width,
    height,
    transparentRatio: transparent / total,
    opaqueRatio: opaque / total,
    semiTransparentRatio: semiTransparent / total,
    opaqueBorderRatio: opaqueBorder / borderPixels,
  };
}

export function assertCleanCutout(buf, limits = CUTOUT_LIMITS) {
  const metrics = measureCutout(buf);
  if (metrics.opaqueBorderRatio > limits.maxOpaqueBorderRatio) {
    throw new Error("cadre résiduel détecté");
  }
  if (metrics.transparentRatio < limits.minTransparentRatio || metrics.opaqueRatio < limits.minOpaqueRatio) {
    throw new Error(`détourage non fiable (${Math.round(metrics.transparentRatio * 100)} % transparent)`);
  }
  if (metrics.semiTransparentRatio > limits.maxSemiTransparentRatio) {
    throw new Error(`halo excessif (${(metrics.semiTransparentRatio * 100).toFixed(2)} % semi-transparent)`);
  }
  return metrics;
}
/**
 * Point d'attache de l'étiquette de prix sur la photo détourée : le haut du col, côté talon
 * (là où passent le dernier œillet et la boucle). Le talon est l'extrémité dont le haut est le
 * plus élevé : la pointe d'une chaussure de profil est toujours plus basse que le col.
 * Renvoie des coordonnées relatives (0 à 1) et le rapport hauteur / largeur de l'image.
 */
export function pointAttache(buf, seuil = 60) {
  const { width, height, data } = PNG.sync.read(buf);
  const haut = new Array(width).fill(-1);
  for (let x = 0; x < width; x++) {
    for (let y = 0; y < height; y++) if (data[(y * width + x) * 4 + 3] > seuil) { haut[x] = y; break; }
  }
  const cols = haut.map((y, x) => [x, y]).filter(([, y]) => y >= 0);
  if (!cols.length) return { ratio: height / width, attache: { x: 0.6, y: 0.1 }, talon: "droite" };
  const x0 = cols[0][0], x1 = cols[cols.length - 1][0], w = x1 - x0 + 1;
  const plusHaut = (a, b) => cols.filter(([x]) => x >= a && x <= b).reduce((m, c) => (c[1] < m[1] ? c : m), [a, height]);
  const g = plusHaut(x0, x0 + w * 0.25), d = plusHaut(x1 - w * 0.25, x1);
  const talon = g[1] <= d[1] ? "gauche" : "droite";
  const [ax, ay] = talon === "gauche" ? plusHaut(x0 + w * 0.08, x0 + w * 0.45) : plusHaut(x1 - w * 0.45, x1 - w * 0.08);
  return { ratio: height / width, attache: { x: ax / width, y: Math.min(1, (ay + height * 0.03) / height) }, talon };
}

/**
 * Type de vue d'une chaussure détourée : « profil » (semelle presque droite, silhouette allongée),
 * « trois-quarts » ou « dessus ». Sert à écarter les photos vues du dessus, moins vendeuses.
 */
export function typeDeVue(buf, seuil = 60) {
  const { width, height, data } = PNG.sync.read(buf);
  const bas = [];
  let x0 = width, x1 = -1, y0 = height, y1 = -1;
  for (let x = 0; x < width; x++) {
    let b = -1;
    for (let y = height - 1; y >= 0; y--) if (data[(y * width + x) * 4 + 3] > seuil) { b = y; break; }
    if (b >= 0) { bas.push([x, b]); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y1 = Math.max(y1, b); }
  }
  for (let y = 0; y < height && y0 === height; y++) for (let x = 0; x < width; x++) if (data[(y * width + x) * 4 + 3] > seuil) { y0 = y; break; }
  if (!bas.length) return "inconnue";
  const w = x1 - x0 + 1, h = y1 - y0 + 1;
  const milieu = bas.filter(([x]) => x > x0 + w * 0.1 && x < x1 - w * 0.1);
  const plate = milieu.filter(([, b]) => y1 - b <= h * 0.06).length / Math.max(1, milieu.length);
  const allonge = w / h;
  // mesuré sur des photos réelles : profils ≥ 0,93 ; vue plongeante de la Reebok Royal Comp 2 : 0,49
  if (plate >= 0.8 && allonge >= 1.7) return "profil";
  if (plate >= 0.6 && allonge >= 1.4) return "trois-quarts";
  return "dessus";
}

/**
 * Sujet coupé par le haut de la photo d'origine (ex. visage d'un mannequin coupé au cadrage) :
 * le haut du détourage est un bord droit et large, alors qu'un sujet entier commence en pointe
 * ou en arrondi (tête, col, empeigne). Mesure : largeur opaque juste sous le premier rang opaque,
 * rapportée à la largeur du sujet.
 */
export function coupeEnHaut(buf, seuil = 0.3, alpha = 160) {
  const { width, height, data } = PNG.sync.read(buf);
  const opaques = (y) => { let n = 0; for (let x = 0; x < width; x++) if (data[(y * width + x) * 4 + 3] > alpha) n++; return n; };
  let y0 = -1;
  for (let y = 0; y < height && y0 < 0; y++) if (opaques(y) > 0) y0 = y;
  if (y0 < 0) return false;
  let x0 = width, x1 = -1;
  for (let y = y0; y < height; y++) for (let x = 0; x < width; x++) if (data[(y * width + x) * 4 + 3] > alpha) { if (x < x0) x0 = x; if (x > x1) x1 = x; }
  const large = Math.max(1, x1 - x0 + 1);
  const bord = Math.max(opaques(Math.min(height - 1, y0 + 2)), opaques(Math.min(height - 1, y0 + 4)));
  return bord / large > seuil;
}

/**
 * Vêtement porté photographié en pied (photo très haute) : on garde le haut de la photo, de la tête aux
 * cuisses, jusqu'à une hauteur de `ratio` fois la largeur. Aucun pixel n'est modifié, l'image est seulement recadrée.
 */
export function recadrerPorte(buf, ratio = 1.45) {
  const img = PNG.sync.read(buf);
  const h = Math.round(img.width * ratio);
  if (img.height <= h * 1.04) return buf;
  const out = new PNG({ width: img.width, height: h });
  img.data.copy(out.data, 0, 0, img.width * h * 4);
  return PNG.sync.write(out);
}
