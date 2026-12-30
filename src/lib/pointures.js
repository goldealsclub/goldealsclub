// Pointures : lecture des formats des boutiques et clés partagées par le site
// (src/lib/sizes.ts) et l'alerte soldes (src/lib/alerte-soldes.js, envoyée par api/).
//
// Une pointure garde sa fraction : 47, 47⅓ (clé 47.33), 47½ (47.5), 47⅔ (47.67).
// Avant le 30/12/2026, 47⅓ et 47½ comptaient comme 47 : un visiteur qui choisissait 47
// voyait « Dispo en 47 » sur des paires qui n'existaient qu'en 47⅓.

/** Pointures plausibles (enfant compris). Au-delà, ce n'est pas une pointure EU. */
export const POINTURE_MIN = 16;
export const POINTURE_MAX = 54;

/**
 * Valeur d'une pointure écrite par une boutique (« 47 », « EU 47 1/3 », « 47,5 », « 47.666 »,
 * « 47⅓ »), arrondie au tiers ou à la demie la plus proche. null si ce n'est pas une pointure.
 */
export function valeurPointure(brut) {
  const s = String(brut || "").trim().toUpperCase().replace(/^(EU|FR)\s*/, "").replace(/\s+/g, " ");
  const m = s.match(/^(\d{2})(?:[.,](\d+)|\s+(\d)\/(\d)|\s*(½|⅓|⅔))?$/);
  if (!m) return null;
  const n = Number(m[1]);
  let frac = 0;
  if (m[2] !== undefined) frac = Number("0." + m[2]);
  else if (m[3] !== undefined) frac = Number(m[3]) / Number(m[4]);
  else if (m[5]) frac = { "½": 0.5, "⅓": 1 / 3, "⅔": 2 / 3 }[m[5]];
  let v;
  if (frac < 0.17) v = n;
  else if (frac < 0.42) v = n + 0.33;
  else if (frac < 0.58) v = n + 0.5;
  else if (frac < 0.83) v = n + 0.67;
  else v = n + 1;
  return v >= POINTURE_MIN && v <= POINTURE_MAX ? v : null;
}

/** 47 → « 47 », 47.33 → « 47.33 » (texte de la clé, stable dans les adresses). */
export const texteValeur = (v) => (Number.isInteger(v) ? String(v) : v.toFixed(2).replace(/0$/, ""));

/** 47.33 → « 47⅓ », 47.5 → « 47½ », 47.67 → « 47⅔ ». */
export function libellePointure(v) {
  const n = Math.floor(v + 1e-9);
  const f = Math.round((v - n) * 100);
  return String(n) + (f === 33 ? "⅓" : f === 50 ? "½" : f === 67 ? "⅔" : "");
}

/** Deux pointures sont « proches » quand l'écart ne dépasse pas une demi-pointure (47 ↔ 46⅔, 47⅓, 47½). */
export const pointuresProches = (a, b) => Math.abs(a - b) <= 0.51;

/** Liste des pointures proposées dans les formulaires (alerte soldes) : 35 à 50, demi-pointures comprises. */
export const POINTURES_FORMULAIRE = Array.from({ length: 31 }, (_, i) => texteValeur(35 + i / 2));
