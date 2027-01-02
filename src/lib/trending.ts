/**
 * Classement « tendance » des offres pour la vitrine du site.
 *
 * Mêmes règles que la sélection des vidéos (remotion/scripts/lib/select-deals.mjs) :
 * modèles de sneakers les plus recherchés, marques mode recherchées, pièces phares
 * de saison, accessoires qui se vendent. Liste établie le 19/10/2026, à rafraîchir
 * chaque saison.
 *
 * Puis mélange des partenaires : Snipes garde la plus grande part (≈ 2 offres sur 5),
 * les autres partenaires se partagent le reste, à tour de rôle.
 */
import type { Deal } from "@/lib/data";

// [motif, poids] : 3 = incontournable du moment, 2 = valeur sûre tendance
const MODELES_SNEAKERS: [RegExp, number][] = [
  [/\bsamba\b/i, 3], [/\bgazelle\b/i, 3], [/\bspezial\b/i, 3], [/\bcampus\b/i, 3], [/\bsl ?72\b/i, 3],
  [/taekwondo/i, 3], [/\btokyo\b/i, 3], [/superstar/i, 2], [/stan smith/i, 2], [/forum (low|84)/i, 2],
  [/air force 1|\baf-?1\b/i, 3], [/\bdunk\b/i, 3], [/vomero ?5/i, 3], [/p-?6000/i, 3], [/air max (dn|plus|tn)\b/i, 3],
  [/air max (1|90|95|97)\b/i, 2], [/cortez/i, 2], [/killshot/i, 2], [/ld-?1000/i, 2], [/blazer/i, 2],
  [/jordan (1|4)\b/i, 3], [/jordan (3|5|6|11)\b/i, 2],
  [/\b1906/i, 3], [/\b9060\b/i, 3], [/\b204l\b/i, 3], [/\b530\b/i, 2], [/\b550\b/i, 2], [/2002r/i, 2], [/\b740\b/i, 2], [/\b327\b/i, 2],
  [/gel-?1130/i, 3], [/gel-?nyc/i, 3], [/kayano 14/i, 3], [/gt-?2160/i, 2], [/gel-?lyte/i, 2], [/gel-?kahana/i, 2],
  [/xt-?6|xt-?4|acs pro/i, 3], [/speedcat/i, 3], [/palermo/i, 2], [/puma suede|\bsuede classic/i, 2],
  [/chuck 70/i, 3], [/chuck taylor/i, 2], [/old skool|knu skool/i, 2], [/\bclub c\b/i, 2], [/classic leather/i, 2],
  [/shadow 6000|jazz original|progrid omni/i, 2], [/clifton|bondi/i, 2],
];

// Marques recherchées : 3 = très tendance, 2 = tendance / rétro qui revient.
const MARQUES: Record<string, number> = {
  nike: 3, jordan: 3, adidas: 3, "adidas originals": 3, "new balance": 3, "the north face": 3, carhartt: 3,
  "carhartt wip": 3, stussy: 3, "stüssy": 3, "ralph lauren": 3, "polo ralph lauren": 3, lacoste: 3,
  "arc'teryx": 3, arcteryx: 3, "karl kani": 3, patagonia: 3, salomon: 3, asics: 3,
  dickies: 2, "helly hansen": 2, ellesse: 2, "mitchell & ness": 2, "new era": 2, kappa: 2, umbro: 2,
  champion: 2, columbia: 2, puma: 2, "project x paris": 2, pegador: 2, "tommy hilfiger": 2, "tommy jeans": 2,
  "calvin klein": 2, "levi's": 2, levis: 2, fila: 2, "sergio tacchini": 2, "le coq sportif": 2, reebok: 2,
  converse: 2, vans: 2, hoka: 2, saucony: 2,
};

// Pièces phares : [motif, famille, poids]
const PIECES: [RegExp, string, number][] = [
  [/tech ?fleece/i, "tech fleece", 3], [/windrunner/i, "windrunner", 3],
  [/firebird|beckenbauer|\bsst\b|track ?(top|jacket|pant)|veste de surv[eê]tement|survêtement|tracksuit/i, "survetement", 3],
  [/doudoune|puffer|nuptse|down jacket|parka/i, "doudoune", 3], [/jersey|maillot(?! de bain)/i, "maillot", 2],
  [/cargo/i, "cargo", 2], [/polaire|fleece|sherpa/i, "polaire", 2], [/hoodie|sweat.*capuche|à capuche/i, "hoodie", 2],
  [/crewneck|sweat-?shirt|\bcrew\b/i, "sweat", 1], [/coupe-?vent|windbreaker|anorak|veste/i, "veste", 1],
  [/jogging|jogger|sweatpants?|pantalon de surv/i, "jogging", 1], [/baggy|wide leg|carpenter|work pant|\bjean/i, "pantalon", 1],
  [/casquette|\bcap\b|snapback|trucker|9forty|9fifty|59fifty|dad hat/i, "casquette", 1],
  [/bonnet|beanie/i, "bonnet", 1], [/banane|fanny|waist ?bag|sling|crossbody|sacoche/i, "sacoche", 2],
  [/sac à dos|backpack/i, "sac a dos", 1],
];

// Peu vendeur en vitrine : technique sport, sous-vêtements, maillots de bain…
const EXCLUS = /football|crampon|\b(fg|ag|sg|tf|mg)\b|rugby|golf|baseball|volley|chaussures de tennis|spikes|pointes|cyclisme|randonn|maillot de bain|bikini|boxer|\bslip|culotte|brassi[eè]re|soutien|chaussette|legging|collant|compression|thermique|base ?layer|arbitre|gardien|protège|ballon|cross ?training|athl[ée]tisme|adizero|cyclisme/i;

// Sport / entraînement : écarté sauf si c'est un modèle iconique (Vomero 5, Kayano 14…).
const SPORT = /training|entra[iî]nement|academy|wrestling|singlet|lutte|fitness|yoga|sans couture|seamless|running|course à pied|trail|tennis|padel|handball|basket(ball)?\b|natation|boxe|judo|karat/i;
// « Maillot » = maillot de club uniquement (saison, domicile/extérieur, rétro).
const MAILLOT_CLUB = /\b\d{2}\/\d{2}\b|\b20\d{2}\b|domicile|ext[ée]rieur|\bhome\b|\baway\b|third|r[ée]tro|vintage/i;
const ENFANT = /enfant|junior|kids|b[ée]b[ée]|tout-?petits|\b(gs|ps|td)\b|fille|gar[cç]on/i;

const horsSaison = (title: string, now = new Date()): boolean => {
  const m = now.getMonth() + 1;
  const hiver = m >= 10 || m <= 3;
  if (hiver) return /\bshorts?\b|\bjorts\b|débardeur|tank top|bermuda|claquette|\bslides?\b|sandale|tongs?\b/i.test(title);
  return /doudoune|puffer|parka|bonnet|beanie/i.test(title);
};

const brandKey = (b?: string | null) => (b || "").trim().toLowerCase();

function modeleSneaker(title: string): [string, number] | null {
  let best: [string, number] | null = null;
  for (const [re, w] of MODELES_SNEAKERS) if (re.test(title) && (!best || w > best[1])) best = [re.source, w];
  return best;
}

function piece(title: string): [string, number] | null {
  for (const [re, name, w] of PIECES) if (re.test(title)) return [name, w];
  return null;
}

// Résultats gardés par offre (02/01/2027) : l'accueil calcule la vitrine de 8 rubriques sur les
// 16 000 offres, soit ~130 000 passages d'expressions régulières au chargement sur téléphone.
const familles = new WeakMap<Deal, string>();
const scores = new WeakMap<Deal, { cle: number; s: number }>();

/** Famille de l'article (un même modèle en 10 coloris = une seule famille). */
export function familyOf(d: Deal): string {
  let f = familles.get(d);
  if (f === undefined) { f = familleDe(d); familles.set(d, f); }
  return f;
}

function familleDe(d: Deal): string {
  const t = d.title || "";
  const m = modeleSneaker(t);
  if (m) return `${brandKey(d.brand)}|${m[0]}`;
  const p = piece(t);
  if (p) return `${brandKey(d.brand)}|${p[0]}`;
  return `${brandKey(d.brand)}|${t.toLowerCase().replace(/[^a-z0-9 ]/g, " ").split(/\s+/).filter(Boolean).slice(0, 3).join(" ")}`;
}

/** Score tendance (0 = rien de recherché). */
export function trendScore(d: Deal, now = new Date()): number {
  // la saison (mois) change le score : clé du cache ; la date du jour ne change rien d'autre
  const cle = now.getFullYear() * 12 + now.getMonth();
  const c = scores.get(d);
  if (c && c.cle === cle) return c.s;
  const s = scoreTendance(d, now);
  scores.set(d, { cle, s });
  return s;
}

function scoreTendance(d: Deal, now: Date): number {
  const t = d.title || "";
  if (!d.image_url || EXCLUS.test(t) || horsSaison(t, now)) return 0;
  const remise = Number(d.discount_percent) || 0;
  if (remise < 20 || remise > 85 || Number(d.sale_price) < 8) return 0;
  const marque = MARQUES[brandKey(d.brand)] || 0;
  const modele = (d.category === "sneakers" ? modeleSneaker(t)?.[1] : 0) || 0;
  const pc = piece(t);
  if (pc?.[0] === "maillot" && !MAILLOT_CLUB.test(t)) return 0;
  const p = pc?.[1] || 0;
  if (!marque && !modele) return 0;
  if (!modele && SPORT.test(t)) return 0;
  // Modèle iconique > marque recherchée > pièce phare, puis la remise départage.
  let s = modele * 4 + marque * 2 + p * 1.5;
  s += Math.min(remise, 70) / 20;
  if (Number(d.sale_price) < 15) s -= 1;
  // Vitrine générale : les articles enfant passent après (le filtre « Enfant » les montre tous).
  if (/enfant|kid/i.test(d.gender || "") || ENFANT.test(t)) s -= 6;
  return Math.max(0, s);
}

const isSnipes = (d: Deal) => /snipes/i.test(d.merchant || "") || /snipes/i.test(d.source || "");
const merchantKey = (d: Deal) => (d.merchant || d.source || "autre").replace(/\s+(FR|EU)$/i, "").trim().toLowerCase();

/**
 * Vitrine : les offres les plus tendance, partenaires mélangés (Snipes ≈ 2 sur 5),
 * une seule offre par famille de modèle et 2 par marque au plus dans les premières.
 */
export function vitrine(deals: Deal[], { limit = 40, snipesPart = 0.4 } = {}): Deal[] {
  const now = new Date();
  const scored = deals
    .map((d) => ({ d, s: trendScore(d, now) }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s);

  // File par partenaire, déjà triée par score.
  const files = new Map<string, Deal[]>();
  for (const { d } of scored) {
    const k = isSnipes(d) ? "snipes" : merchantKey(d);
    if (!files.has(k)) files.set(k, []);
    files.get(k)!.push(d);
  }
  const autres = [...files.keys()].filter((k) => k !== "snipes")
    // le partenaire dont la meilleure offre est la plus tendance passe en premier
    .sort((a, b) => trendScore(files.get(b)![0], now) - trendScore(files.get(a)![0], now));

  const out: Deal[] = [];
  const familles = new Set<string>();
  const parMarque = new Map<string, number>();
  const prendre = (k: string): boolean => {
    const f = files.get(k);
    while (f && f.length) {
      const d = f.shift()!;
      const fam = familyOf(d);
      const b = brandKey(d.brand);
      if (familles.has(fam)) continue;
      if ((parMarque.get(b) || 0) >= Math.max(2, Math.ceil(out.length / 4))) { continue; }
      familles.add(fam);
      parMarque.set(b, (parMarque.get(b) || 0) + 1);
      out.push(d);
      return true;
    }
    return false;
  };

  let iAutre = 0, nSnipes = 0;
  let bloque = 0;
  while (out.length < limit && bloque < 2 * (autres.length + 1)) {
    const veutSnipes = files.get("snipes")?.length && (nSnipes < Math.round((out.length + 1) * snipesPart) || !autres.length);
    let ok = false;
    if (veutSnipes) { ok = prendre("snipes"); if (ok) nSnipes++; }
    if (!ok && autres.length) {
      for (let tries = 0; tries < autres.length && !ok; tries++) {
        ok = prendre(autres[iAutre % autres.length]);
        iAutre++;
      }
    }
    if (!ok && !veutSnipes && files.get("snipes")?.length) { ok = prendre("snipes"); if (ok) nSnipes++; }
    bloque = ok ? 0 : bloque + 1;
  }
  return out;
}
