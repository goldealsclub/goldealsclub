/**
 * Tailles des offres, normalisées pour le filtre « Taille ».
 *
 * Les flux des marchands donnent des tailles très hétérogènes (« 42 », « 42.5 »,
 * « 42 2/3 », « 36.666 », « XL », « 2XL », « 7 - 8 ANS », « 12-13Y », « 140 »,
 * « ONE SIZE », « L,M,S »…). On les ramène à des repères simples :
 *   p:42     pointure 42 exactement ; p:42.5 (42½), p:42.33 (42⅓), p:42.67 (42⅔)
 *   t:M      taille de vêtement (XXS → 6XL), t:38 taille française numérique
 *   e:7      enfant, tranche d'âge 7-8 ans (âges « ans »/« Y » et tailles en cm)
 *   u        taille unique
 *
 * Une pointure n'est jamais arrondie : 47⅓ n'est pas 47. Le filtre peut inclure les
 * pointures proches (±½ pointure) sur demande, et l'indique alors sur la carte.
 */
import type { Deal } from "@/lib/data";
import { valeurPointure, texteValeur, libellePointure, pointuresProches } from "@/lib/pointures.js";

export type FamilleTaille = "pointure" | "vetement" | "enfant" | "unique";

const LETTRES = ["XXS", "XS", "S", "M", "L", "XL", "XXL", "3XL", "4XL", "5XL", "6XL"];
const ALIAS: Record<string, string> = { "2XS": "XXS", "2XL": "XXL", XXXL: "3XL", XXXXL: "4XL", "XXXXXL": "5XL" };

/** Tranche d'âge de 2 ans, au format des boutiques (« 5-6 ans », « 7-8 ans »…). */
const tranche = (age: number) => Math.max(1, Math.min(15, Math.floor((age - 1) / 2) * 2 + 1));
/** Âge approximatif d'une taille enfant en cm (104 cm ≈ 4 ans, 176 cm ≈ 16 ans). */
const ageDeCm = (cm: number) => Math.round((cm - 80) / 6);

export function normaliserTaille(brut: string, categorie?: string): string[] {
  const s = (brut || "").trim().toUpperCase().replace(/\s+/g, " ");
  if (!s) return [];
  if (/^(TAILLE UNIQUE|ONE ?SIZE|TU|OS|UNIQUE|NS)$/.test(s)) return ["u"];

  // Enfant : « 7 - 8 ANS », « 12-13Y », « 8 ANS », « 8A »
  const ans = s.match(/^(\d{1,2})\s*(?:-\s*\d{1,2}\s*)?(ANS?|Y|YRS?|A)$/);
  if (ans) return [`e:${tranche(Number(ans[1]))}`];
  // Enfant : tailles en cm (« 140 », « 110/116 »)
  const cm = s.match(/^(\d{2,3})(?:\s*\/\s*\d{2,3})?(?:\s*CM)?$/);
  if (cm && Number(cm[1]) >= 86 && Number(cm[1]) <= 176) return [`e:${tranche(ageDeCm(Number(cm[1])))}`];

  // Lettres, éventuellement combinées (« S/M », « L-XL »)
  const morceaux = s.split(/\s*[/-]\s*/).map((m) => ALIAS[m] || m);
  if (morceaux.every((m) => LETTRES.includes(m))) return [...new Set(morceaux)].map((m) => `t:${m}`);

  // Pointures (chaussures) : la fraction est gardée (47⅓ ≠ 47).
  if (categorie === "sneakers") {
    const v = valeurPointure(s);
    return v === null ? [] : [`p:${texteValeur(v)}`];
  }
  // Tailles numériques de vêtements : 38, 40… et tour de taille (jeans, pantalons)
  const num = s.replace(/^(EU|FR)\s*/, "").match(/^(\d{2})$/);
  if (num) {
    const n = Number(num[1]);
    if (n >= 32 && n <= 58 && n % 2 === 0) return [`t:${n}`];
    if (n >= 24 && n <= 40) return [`t:${n}`];
  }
  return [];
}

/**
 * Tailles brutes d'une offre, une par valeur : certaines boutiques envoient une liste
 * dans un seul champ (« L,M,S », « 128,140,152 ») ; « 42,5 » reste une demi-pointure.
 */
export function taillesBrutes(d: Pick<Deal, "sizes">): string[] {
  const out: string[] = [];
  for (const s of d.sizes || []) {
    const v = String(s || "").trim();
    if (!v) continue;
    if (v.includes(",") && !/^(EU |FR )?\d{2},\d+$/i.test(v)) out.push(...v.split(",").map((x) => x.trim()).filter(Boolean));
    else out.push(v);
  }
  return out;
}

/** Repères de taille d'une offre (vide si le marchand ne donne pas les tailles). */
export function taillesDe(d: Pick<Deal, "sizes" | "category">): string[] {
  if (!d.sizes?.length) return [];
  const out = new Set<string>();
  for (const s of taillesBrutes(d)) for (const t of normaliserTaille(s, d.category)) out.add(t);
  return [...out];
}

export const familleDe = (cle: string): FamilleTaille =>
  cle.startsWith("p:") ? "pointure" : cle.startsWith("e:") ? "enfant" : cle === "u" ? "unique" : "vetement";

/** Ordre d'affichage : pointures croissantes, lettres XXS→6XL puis numériques, âges croissants. */
export function ordreTaille(cle: string): number {
  const v = cle.slice(2);
  if (cle.startsWith("p:")) return 1000 + Number(v);
  if (cle.startsWith("t:")) return LETTRES.includes(v) ? 2000 + LETTRES.indexOf(v) : 2100 + Number(v);
  if (cle.startsWith("e:")) return 3000 + Number(v);
  return 4000;
}

export function libelleTaille(cle: string, lang: "fr" | "en" | "es" = "fr"): string {
  if (cle === "u") return { fr: "Taille unique", en: "One size", es: "Talla única" }[lang];
  const v = cle.slice(2);
  if (cle.startsWith("e:")) {
    const a = Number(v);
    return `${a}-${a + 1} ${{ fr: "ans", en: "yrs", es: "años" }[lang]}`;
  }
  if (cle.startsWith("p:")) return libellePointure(Number(v));
  return v;
}

/** Taille brute mise en forme pour l'affichage (« 42 2/3 » → « 42⅔ », « 40.5 » → « 40½ », « 2XL » → « XXL »). */
export function afficherTaille(brut: string): string {
  const s = (brut || "").trim().replace(/^(EU|FR)\s*/i, "");
  const v = /^\d{2}([.,]\d+|\s+\d\/\d|½|⅓|⅔)?$/.test(s) ? valeurPointure(s) : null;
  if (v !== null) return libellePointure(v);
  const u = s.toUpperCase();
  return ALIAS[u] || (/^(ONE ?SIZE|TU|OS)$/.test(u) ? "Taille unique" : s);
}

/** Tailles brutes d'une offre, sans doublon d'affichage, dans l'ordre naturel (pointures, XS→6XL, âges). */
export function taillesTriees(d: Pick<Deal, "sizes" | "category">): string[] {
  const vues = new Map<string, number>();
  for (const brut of taillesBrutes(d)) {
    const lib = afficherTaille(brut);
    if (vues.has(lib)) continue;
    const cle = normaliserTaille(brut, d.category)[0];
    vues.set(lib, cle ? ordreTaille(cle) : 9000);
  }
  return [...vues.entries()].sort((a, b) => a[1] - b[1] || a[0].localeCompare(b[0])).map(([l]) => l);
}

/**
 * Correspondance entre les tailles d'une offre et les tailles cherchées.
 *   exactes : tailles de l'offre identiques à une taille cherchée ;
 *   proches : pointures à ½ pointure près (seulement si `proches` est demandé).
 */
export function correspondance(cles: string[], voulues: string[], proches = false): { exactes: string[]; proches: string[] } {
  const exactes = cles.filter((k) => voulues.includes(k));
  if (!proches) return { exactes, proches: [] };
  const pv = voulues.filter((k) => k.startsWith("p:")).map((k) => Number(k.slice(2)));
  const pr = cles.filter((k) => k.startsWith("p:") && !exactes.includes(k) && pv.some((v) => pointuresProches(v, Number(k.slice(2)))));
  return { exactes, proches: pr };
}

/** Tailles mémorisées du visiteur (« Mes tailles », choisies dans le filtre). */
export function mesTaillesEnregistrees(): string[] {
  try { return JSON.parse(localStorage.getItem("gdc:mes-tailles") || "[]"); } catch { return []; }
}
