/**
 * Moteur de recherche du site (barre de l'en-tête, page /recherche).
 *
 * Avant le 30/12/2026, la recherche acceptait toute « sous-suite » de lettres : « Harden »
 * trouvait 3 155 offres (h…a…r…d…e…n dans n'importe quel titre long), et « Voir tous les
 * résultats » renvoyait vers l'accueil sans rien filtrer.
 *
 * Principe :
 *  - la requête est découpée en mots ; chaque mot doit se retrouver dans la marque, le titre,
 *    la boutique ou la catégorie de l'offre (début de mot ; nombres entiers : 530 ≠ 5300) ;
 *  - abréviations courantes (NB, AF1, TN, TNF…) remplacées par leurs formes complètes ;
 *  - genre (« homme »), catégorie (« veste »), couleur (« rose ») et taille (« taille 47,5 »)
 *    deviennent des critères ;
 *  - faute de frappe : un mot inconnu du catalogue est remplacé par le mot connu le plus proche ;
 *  - résultats exacts d'abord ; à part, des résultats similaires (couleur non précisée,
 *    pointure proche, autre genre, un mot en moins) clairement séparés.
 */
import type { Deal, Category, Gender } from "@/lib/data";
import { taillesDe, normaliserTaille, correspondance } from "@/lib/sizes";
import { valeurPointure, texteValeur } from "@/lib/pointures.js";

/* ───────────── Normalisation ───────────── */

export const normaliser = (s: string) =>
  (s || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/(\d),(\d)/g, "$1.$2")
    .replace(/[''`´]/g, "")
    .replace(/[^a-z0-9.½⅓⅔/]+/g, " ")
    .replace(/(^|\s)\.+|\.+(\s|$)/g, " ")
    .replace(/\s+/g, " ")
    .trim();

const mots = (s: string) => normaliser(s).split(" ").filter(Boolean);

/* ───────────── Vocabulaire ───────────── */

/** Abréviations et surnoms → formes possibles (une seule doit être présente). */
const SYNONYMES: Record<string, string[]> = {
  nb: ["new balance"],
  newbalance: ["new balance"],
  af1: ["air force 1", "af1"],
  "air force one": ["air force 1"],
  tn: ["air max plus"],
  tns: ["air max plus"],
  requin: ["air max plus"],
  aj1: ["air jordan 1", "jordan 1"],
  aj4: ["air jordan 4", "jordan 4"],
  aj11: ["air jordan 11", "jordan 11"],
  am90: ["air max 90"],
  am95: ["air max 95"],
  am97: ["air max 97"],
  am1: ["air max 1"],
  tnf: ["the north face", "north face"],
  northface: ["north face"],
  ua: ["under armour"],
  "doc martens": ["dr martens"],
  docs: ["dr martens"],
  drmartens: ["dr martens"],
  "dr. martens": ["dr martens"],
  ralph: ["ralph lauren"],
  lacost: ["lacoste"],
  carhart: ["carhartt"],
  cdg: ["comme des garcons"],
  jd: ["jd sports"],
  yeezy: ["yeezy"],
  sb: ["sb"],
};

/** Mots qui ne disent rien de l'article. */
const VIDES = new Set(["de", "du", "des", "la", "le", "les", "l", "d", "pour", "en", "et", "un", "une", "chez", "avec", "a", "au", "aux", "promo", "promos", "soldes", "solde", "pas", "cher", "deal", "deals", "offre", "offres"]);

const GENRES: Record<string, Gender> = {
  homme: "homme", hommes: "homme", men: "homme", mens: "homme", man: "homme", masculin: "homme",
  femme: "femme", femmes: "femme", women: "femme", womens: "femme", woman: "femme", wmns: "femme", feminin: "femme",
  enfant: "enfant", enfants: "enfant", kids: "enfant", kid: "enfant", junior: "enfant", juniors: "enfant", bebe: "enfant", fille: "enfant", garcon: "enfant", ado: "enfant",
};

const CATEGORIES: Record<string, Category> = {
  sneakers: "sneakers", sneaker: "sneakers", baskets: "sneakers", chaussure: "sneakers", chaussures: "sneakers", shoes: "sneakers",
  veste: "vestes", vestes: "vestes", blouson: "vestes", blousons: "vestes", manteau: "vestes", manteaux: "vestes", jacket: "vestes", jackets: "vestes",
  hoodie: "hoodies", hoodies: "hoodies", sweat: "hoodies", sweats: "hoodies", sweatshirt: "hoodies", sweatshirts: "hoodies",
  tshirt: "t-shirts", tshirts: "t-shirts", tee: "t-shirts", tees: "t-shirts", teeshirt: "t-shirts",
  pantalon: "pantalons", pantalons: "pantalons", jogging: "pantalons", joggings: "pantalons", jogger: "pantalons",
  accessoire: "accessoires", accessoires: "accessoires",
};

/** Couleurs : mot français et équivalents (titres des boutiques en français, anglais ou allemand). */
const COULEURS: Record<string, string[]> = {
  noir: ["noir", "noire", "black", "schwarz"], noire: ["noir", "noire", "black"], black: ["noir", "black"],
  blanc: ["blanc", "blanche", "white", "weiss"], blanche: ["blanc", "blanche", "white"], white: ["blanc", "white"],
  rose: ["rose", "pink"], pink: ["rose", "pink"],
  rouge: ["rouge", "red", "rot"], red: ["rouge", "red"],
  bleu: ["bleu", "bleue", "blue", "navy", "marine"], blue: ["bleu", "blue"], marine: ["marine", "navy"],
  vert: ["vert", "verte", "green", "kaki", "khaki", "olive"], green: ["vert", "green"], kaki: ["kaki", "khaki"],
  gris: ["gris", "grise", "grey", "gray"], grey: ["gris", "grey", "gray"],
  beige: ["beige", "sable", "sand", "cream", "creme"], creme: ["creme", "cream", "ecru"],
  marron: ["marron", "brown", "brun", "chocolat"], brown: ["marron", "brown"],
  jaune: ["jaune", "yellow"], orange: ["orange"], violet: ["violet", "purple", "lilas", "lilac"],
  dore: ["dore", "gold"], argent: ["argent", "silver"],
};

/* ───────────── Analyse de la requête ───────────── */

export type Groupe = { formes: string[][]; mou?: boolean; corrige?: string; brut: string };

export interface Analyse {
  brute: string;
  groupes: Groupe[];
  genre: Gender | null;
  categorie: Category | null;
  tailles: string[];
  /** Requête sans les mots de taille (« nike taille 47,5 » → « nike »). */
  sansTailles: string;
}

/** « taille 47,5 », « pointure 47 », « 47½ », « t 42 », « taille M » : tailles de la requête. */
function extraireTailles(ws: string[]): { reste: string[]; tailles: string[] } {
  const reste: string[] = [];
  const tailles: string[] = [];
  for (let i = 0; i < ws.length; i++) {
    const w = ws[i];
    const suivant = ws[i + 1];
    if ((w === "taille" || w === "pointure" || w === "t" || w === "size") && suivant) {
      // « taille 47 1/2 »
      const frac = ws[i + 2] && /^\d\/\d$/.test(ws[i + 2]) ? ` ${ws[i + 2]}` : "";
      const v = valeurPointure(suivant + frac);
      if (v !== null) { tailles.push(`p:${texteValeur(v)}`); i += frac ? 2 : 1; continue; }
      const t = normaliserTaille(suivant, "hoodies");
      if (t.length) { tailles.push(...t); i += 1; continue; }
    }
    // pointure écrite avec sa fraction (« 47.5 », « 42½ »), sans le mot « taille »
    if (/^\d{2}(\.\d+|½|⅓|⅔)$/.test(w)) {
      const v = valeurPointure(w);
      if (v !== null) { tailles.push(`p:${texteValeur(v)}`); continue; }
    }
    reste.push(w);
  }
  return { reste, tailles };
}

export function analyser(q: string): Analyse {
  let texte = ` ${normaliser(q)} `;
  // Synonymes de plusieurs mots d'abord (« air force one »)
  const groupes: Groupe[] = [];
  for (const [cle, formes] of Object.entries(SYNONYMES)) {
    if (!cle.includes(" ") && !cle.includes(".")) continue;
    const c = ` ${normaliser(cle)} `;
    if (texte.includes(c)) {
      texte = texte.replace(c, " ");
      groupes.push({ formes: formes.map(mots), brut: cle });
    }
  }
  const { reste, tailles } = extraireTailles(texte.split(" ").filter(Boolean));
  let genre: Gender | null = null;
  let categorie: Category | null = null;
  for (const w of reste) {
    if (VIDES.has(w)) continue;
    if (GENRES[w]) { genre = GENRES[w]; continue; }
    if (CATEGORIES[w]) { categorie = CATEGORIES[w]; continue; }
    if (COULEURS[w]) { groupes.push({ formes: COULEURS[w].map((x) => [x]), mou: true, brut: w }); continue; }
    if (SYNONYMES[w]) { groupes.push({ formes: SYNONYMES[w].map(mots), brut: w }); continue; }
    groupes.push({ formes: [[w]], brut: w });
  }
  return { brute: q.trim(), groupes, genre, categorie, tailles, sansTailles: tailles.length ? extraireTailles(normaliser(q).split(" ").filter(Boolean)).reste.join(" ") : q.trim() };
}

/* ───────────── Index des offres ───────────── */

interface Fiche { mots: string[]; titre: string[]; marque: string; refs: string[] }
const index = new WeakMap<Deal, Fiche>();

const LIB_CAT: Record<string, string> = { sneakers: "sneakers baskets", vestes: "veste", hoodies: "hoodie sweat", "t-shirts": "t shirt", pantalons: "pantalon", accessoires: "accessoire" };

function fiche(d: Deal): Fiche {
  let f = index.get(d);
  if (f) return f;
  const marque = normaliser(d.brand);
  const titre = mots(d.title);
  const boutique = mots((d.merchant || "").replace(/\s+(FR|EU|UK|DE)$/i, ""));
  // Références produit (« dv0788-001 ») : lues dans l'adresse de la fiche chez la boutique.
  const refs = ((d.product_url || "").split(/[?#]/)[0].toLowerCase().match(/[a-z]{1,4}\d{3,}[a-z0-9]*(?:-\d{2,3})?/g) || []).map((r) => r.replace(/-/g, ""));
  f = { mots: [...marque.split(" "), ...titre, ...boutique, ...mots(LIB_CAT[d.category] || "")], titre, marque, refs };
  index.set(d, f);
  return f;
}

/** Le mot cherché correspond-il au mot de l'offre ? Début de mot ; un nombre doit être entier (530 ≠ 5300, mais 990 → 990v6). */
function motCorrespond(cherche: string, mot: string): boolean {
  if (/^\d+$/.test(cherche)) return mot === cherche || (mot.startsWith(cherche) && /^[a-z]/.test(mot.slice(cherche.length)));
  if (cherche.length <= 2) return mot === cherche;
  return mot.startsWith(cherche);
}

/** Une forme (suite de mots) apparaît-elle, dans l'ordre et d'affilée, parmi les mots de l'offre ? */
function formePresente(forme: string[], ws: string[]): boolean {
  if (forme.length === 1) return ws.some((w) => motCorrespond(forme[0], w));
  outer: for (let i = 0; i + forme.length <= ws.length; i++) {
    for (let k = 0; k < forme.length; k++) {
      const dernier = k === forme.length - 1;
      if (dernier ? !motCorrespond(forme[k], ws[i + k]) : ws[i + k] !== forme[k]) continue outer;
    }
    return true;
  }
  return false;
}

function groupePresent(g: Groupe, f: Fiche): boolean {
  if (g.formes.some((forme) => formePresente(forme, f.mots))) return true;
  // Référence produit (lettres + chiffres)
  const b = g.formes[0].join("");
  return /[a-z]/.test(b) && /\d/.test(b) && b.length >= 5 && f.refs.some((r) => r.startsWith(b.replace(/[^a-z0-9]/g, "")));
}

/* ───────────── Fautes de frappe ───────────── */

function distance(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let min = i;
    for (let j = 1; j <= b.length; j++) {
      cur[j] = a[i - 1] === b[j - 1] ? prev[j - 1] : 1 + Math.min(prev[j], cur[j - 1], prev[j - 1]);
      if (cur[j] < min) min = cur[j];
    }
    if (min > max) return max + 1;
    prev = cur;
  }
  return prev[b.length];
}

const vocabulaires = new WeakMap<Deal[], Map<string, number>>();
function vocabulaire(deals: Deal[]): Map<string, number> {
  let v = vocabulaires.get(deals);
  if (v) return v;
  v = new Map();
  for (const d of deals) for (const w of fiche(d).mots) if (w.length >= 3 && !/^\d+$/.test(w)) v.set(w, (v.get(w) || 0) + 1);
  vocabulaires.set(deals, v);
  return v;
}

/** Mot connu le plus proche (« gazele » → « gazelle »), ou null. */
export function corriger(w: string, deals: Deal[]): string | null {
  if (w.length < 4 || /\d/.test(w)) return null;
  const voc = vocabulaire(deals);
  for (const k of voc.keys()) if (k.startsWith(w)) return null; // mot connu : rien à corriger
  const max = w.length <= 6 ? 1 : 2;
  let meilleur: string | null = null;
  let score = Infinity;
  for (const [k, n] of voc) {
    if (Math.abs(k.length - w.length) > max) continue;
    const dist = distance(w, k, max);
    if (dist > max) continue;
    const s = dist * 1000 - Math.min(n, 999);
    if (s < score) { score = s; meilleur = k; }
  }
  return meilleur;
}

/* ───────────── Recherche ───────────── */

export interface Resultats {
  analyse: Analyse;
  /** Toutes les conditions de la requête sont remplies. */
  exacts: Deal[];
  /** Proches de la requête : couleur non indiquée, pointure proche, autre genre, un mot en moins. */
  similaires: Deal[];
  /** Raison des résultats similaires, pour le dire au visiteur. */
  raisonSimilaires: "couleur" | "pointure" | "genre" | "mot" | null;
  /** Mots corrigés (faute de frappe) : { tapé: corrigé }. */
  corrections: Record<string, string>;
}

function pertinence(d: Deal, a: Analyse): number {
  const f = fiche(d);
  let s = 0;
  for (const g of a.groupes) {
    if (g.mou) continue;
    // mot trouvé dans le titre ou la marque (et pas seulement dans le nom de la boutique)
    if (g.formes.some((forme) => formePresente(forme, f.titre))) s += 30;
    if (g.formes.some((forme) => forme.join(" ") === f.marque)) s += 25;
    // titre qui commence par le mot cherché
    if (g.formes.some((forme) => f.titre.slice(0, forme.length).join(" ") === forme.join(" "))) s += 10;
  }
  for (const g of a.groupes) if (g.mou && g.formes.some((forme) => formePresente(forme, f.titre))) s += 15;
  s -= Math.min(f.titre.length, 20); // titres courts : plus proches de la requête
  if (a.genre !== "enfant" && d.gender === "enfant") s -= 12; // modèles adultes d'abord, sauf demande contraire
  s += Math.min(d.discount_percent ?? 0, 70) * 0.15;
  return s;
}

export function rechercher(deals: Deal[], q: string, opts: { proches?: boolean } = {}): Resultats {
  const a = analyser(q);
  const vide: Resultats = { analyse: a, exacts: [], similaires: [], raisonSimilaires: null, corrections: {} };
  if (!a.groupes.length && !a.categorie && !a.tailles.length && !a.genre) return vide;

  // Fautes de frappe : mot absent du catalogue → mot connu le plus proche.
  const corrections: Record<string, string> = {};
  for (const g of a.groupes) {
    if (g.mou || g.formes.length !== 1 || g.formes[0].length !== 1) continue;
    const c = corriger(g.formes[0][0], deals);
    if (c) { corrections[g.formes[0][0]] = c; g.formes = [[c]]; g.corrige = c; }
  }

  const durs = a.groupes.filter((g) => !g.mou);
  const mous = a.groupes.filter((g) => g.mou);
  const genreOk = (d: Deal, genre: Gender | null) => !genre || d.gender === genre || d.gender === "unisexe";
  const tl = (d: Deal) => taillesDe(d);
  const base = deals.filter((d) => (!a.categorie || d.category === a.categorie) && durs.every((g) => groupePresent(g, fiche(d))));

  const exacts = base.filter((d) => genreOk(d, a.genre) && mous.every((g) => groupePresent(g, fiche(d)))
    && (!a.tailles.length || correspondance(tl(d), a.tailles, false).exactes.length > 0));
  const tri = (l: Deal[]) => l.map((d) => [d, pertinence(d, a)] as const).sort((x, y) => y[1] - x[1]).map(([d]) => d);

  // Résultats similaires, du plus proche au plus lointain ; on s'arrête au premier qui donne quelque chose.
  const dejà = new Set(exacts.map((d) => d.id));
  const essais: [Resultats["raisonSimilaires"], () => Deal[]][] = [
    ["couleur", () => (mous.length ? base.filter((d) => genreOk(d, a.genre) && (!a.tailles.length || correspondance(tl(d), a.tailles).exactes.length > 0)) : [])],
    ["pointure", () => (a.tailles.length ? base.filter((d) => genreOk(d, a.genre) && correspondance(tl(d), a.tailles, true).proches.length > 0) : [])],
    ["genre", () => (a.genre && !a.tailles.length ? base.filter((d) => !genreOk(d, a.genre)) : [])],
    ["mot", () => {
      if (exacts.length || durs.length < 2) return [];
      // Tous les mots sauf un (le moins fréquent d'abord : « new balance 530 homme » → 530 gardé)
      const out: Deal[] = [];
      for (let i = durs.length - 1; i >= 0 && !out.length; i--) {
        const autres = durs.filter((_, k) => k !== i);
        for (const d of deals) if ((!a.categorie || d.category === a.categorie) && autres.every((g) => groupePresent(g, fiche(d)))) out.push(d);
      }
      return out;
    }],
  ];
  let similaires: Deal[] = [];
  let raison: Resultats["raisonSimilaires"] = null;
  if (opts.proches !== false) {
    for (const [r, f] of essais) {
      const l = f().filter((d) => !dejà.has(d.id));
      if (l.length) { similaires = tri(l); raison = r; break; }
    }
  }
  return { analyse: a, exacts: tri(exacts), similaires, raisonSimilaires: raison, corrections };
}

/* ───────────── Suggestions en direct ───────────── */

export interface Suggestions { marques: { nom: string; n: number }[]; boutiques: { nom: string; n: number }[] }

export function suggestions(deals: Deal[], q: string, max = 5): Suggestions {
  const n = normaliser(q);
  if (n.length < 2) return { marques: [], boutiques: [] };
  const syn = SYNONYMES[n]?.[0];
  const cherche = (nom: string) => {
    const x = normaliser(nom);
    return x.startsWith(n) || x.split(" ").some((w) => w.startsWith(n)) || (!!syn && x.startsWith(syn));
  };
  const marques = new Map<string, number>();
  const boutiques = new Map<string, number>();
  for (const d of deals) {
    if (d.brand && cherche(d.brand)) marques.set(d.brand, (marques.get(d.brand) || 0) + 1);
    const b = (d.merchant || "").replace(/\s+(FR|EU|UK|DE)$/i, "");
    if (b && cherche(b)) boutiques.set(b, (boutiques.get(b) || 0) + 1);
  }
  const trier = (m: Map<string, number>) => [...m.entries()].sort((x, y) => y[1] - x[1]).slice(0, max).map(([nom, k]) => ({ nom, n: k }));
  return { marques: trier(marques), boutiques: trier(boutiques) };
}

/** Adresse de la page de résultats. */
export const lienRecherche = (q: string) => `/recherche?q=${encodeURIComponent(q.trim())}`;
