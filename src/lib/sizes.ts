/**
 * Tailles des offres, normalisées pour le filtre « Taille ».
 *
 * Les flux des marchands donnent des tailles très hétérogènes (« 42 », « 42.5 »,
 * « 42 2/3 », « 36.666 », « XL », « 2XL », « 7 - 8 ANS », « 12-13Y », « 140 »,
 * « ONE SIZE »…). On les ramène à des repères simples :
 *   p:42  pointure 42 (42, 42½, 42⅓, 42⅔ comptent comme 42)
 *   t:M   taille de vêtement (XXS → 3XL), t:38 taille française numérique
 *   e:7   enfant, tranche d'âge 7-8 ans (âges « ans »/« Y » et tailles en cm)
 *   u     taille unique
 */
import type { Deal } from "@/lib/data";

export type FamilleTaille = "pointure" | "vetement" | "enfant" | "unique";

const LETTRES = ["XXS", "XS", "S", "M", "L", "XL", "XXL", "3XL"];
const ALIAS: Record<string, string> = { "2XL": "XXL", XXXL: "3XL", "4XL": "3XL", "5XL": "3XL", XXXXL: "3XL" };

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

  // Pointures et tailles numériques : « 42 », « 42.5 », « 42,5 », « 42 2/3 », « 36.666 », « EU 42 »
  const num = s.replace(/^(EU|FR)\s*/, "").match(/^(\d{2})(?:[.,]\d+|\s+\d\/\d|½|⅓|⅔)?$/);
  if (num) {
    const n = Number(num[1]);
    const chaussure = categorie === "sneakers";
    if (chaussure && n >= 16 && n <= 50) return [`p:${n}`];
    if (!chaussure && n >= 32 && n <= 58 && n % 2 === 0) return [`t:${n}`];
    if (!chaussure && n >= 24 && n <= 40) return [`t:${n}`]; // tour de taille (jeans, pantalons)
  }
  return [];
}

/** Repères de taille d'une offre (vide si le marchand ne donne pas les tailles). */
export function taillesDe(d: Pick<Deal, "sizes" | "category">): string[] {
  if (!d.sizes?.length) return [];
  const out = new Set<string>();
  for (const s of d.sizes) for (const t of normaliserTaille(s, d.category)) out.add(t);
  return [...out];
}

export const familleDe = (cle: string): FamilleTaille =>
  cle.startsWith("p:") ? "pointure" : cle.startsWith("e:") ? "enfant" : cle === "u" ? "unique" : "vetement";

/** Ordre d'affichage : pointures croissantes, lettres XXS→3XL puis numériques, âges croissants. */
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
  return v;
}

/** Taille brute mise en forme pour l'affichage (« 42 2/3 » → « 42⅔ », « 40.5 » → « 40½ », « 2XL » → « XXL »). */
export function afficherTaille(brut: string): string {
  const s = (brut || "").trim().replace(/^(EU|FR)\s*/i, "");
  const m = s.match(/^(\d{2})(?:[.,](\d+)|\s+(\d)\/(\d))$/);
  if (m) {
    const frac = m[2] !== undefined ? Number("0." + m[2]) : Number(m[3]) / Number(m[4]);
    const sym = frac > 0.6 ? "⅔" : frac > 0.4 ? "½" : frac > 0.2 ? "⅓" : "";
    return m[1] + sym;
  }
  const u = s.toUpperCase();
  return ALIAS[u] || (/^(ONE ?SIZE|TU|OS)$/.test(u) ? "Taille unique" : s);
}

/** Tailles brutes d'une offre, sans doublon d'affichage, dans l'ordre naturel (pointures, XS→3XL, âges). */
export function taillesTriees(d: Pick<Deal, "sizes" | "category">): string[] {
  const vues = new Map<string, number>();
  for (const brut of d.sizes || []) {
    const lib = afficherTaille(brut);
    if (vues.has(lib)) continue;
    const cle = normaliserTaille(brut, d.category)[0];
    const fr = parseFloat(brut.replace(",", ".")) || 0;
    vues.set(lib, cle ? ordreTaille(cle) + (fr % 1) : 9000);
  }
  return [...vues.entries()].sort((a, b) => a[1] - b[1] || a[0].localeCompare(b[0])).map(([l]) => l);
}

/** Tailles mémorisées du visiteur (« Mes tailles », choisies dans le filtre). */
export function mesTaillesEnregistrees(): string[] {
  try { return JSON.parse(localStorage.getItem("gdc:mes-tailles") || "[]"); } catch { return []; }
}
