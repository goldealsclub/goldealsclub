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