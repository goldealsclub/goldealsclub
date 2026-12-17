// Page « Vu en vidéo » (/video) : retrouver sur le site exactement les articles d'une
// vidéo du jour. Les vidéos et la liste de leurs articles viennent de
// public/videos/manifest.json (copié au build depuis site-videos.json, voir
// scripts/site-videos/publish.mjs) ; les prix affichés sont ceux du catalogue de la nuit.
import type { Deal } from "@/lib/data";
import { marquePhare, scoreOffre } from "@/lib/selections.js";

export type OffreVideo = { id: string; titre?: string; marque?: string };
export type VideoDuJour = {
  theme: string;
  label: string;
  date: string;
  video: string;
  poster: string;
  offres?: OffreVideo[];
};

export const THEMES_VIDEO = ["pepite", "sneakers", "vetements", "accessoires", "enfants"] as const;

const VETEMENTS = new Set(["t-shirts", "pantalons", "vestes", "hoodies"]);
const estEnfant = (d: Deal) =>
  /enfant|kid/i.test(d.gender || "") || /enfant|junior|kids|\b(gs|ps|td)\b|tout-?petits|b[ée]b[ée]/i.test(d.title || "");

/** Même découpage que les vidéos (remotion/scripts/lib/select-deals.mjs), en plus simple. */
export function dansLeTheme(d: Deal, theme: string): boolean {
  const cat = String(d.category || "").toLowerCase();
  if (theme === "enfants") return estEnfant(d);
  if (estEnfant(d)) return false;
  if (theme === "sneakers" || theme === "pepite") return cat === "sneakers";
  if (theme === "vetements") return VETEMENTS.has(cat);
  if (theme === "accessoires") return cat === "accessoires";
  return false;
}

/**
 * Articles d'une vidéo, dans l'ordre de la vidéo, au prix du catalogue de la nuit.
 * Un article absent du catalogue (stock épuisé, prix changé) est compté dans `absents`.
 * S'il reste moins de `minimum` articles, on complète avec les meilleures promos du thème
 * (`complement`), en le disant sur la page.
 */
export function articlesDeLaVideo(v: VideoDuJour, catalogue: Deal[], minimum = 4) {
  const parId = new Map(catalogue.map((d) => [d.id, d]));
  const prevus = (v.offres || []).filter((o) => o && o.id);
  const trouves: Deal[] = [];
  for (const o of prevus) {
    const d = parId.get(o.id);
    if (d && Number(d.sale_price) > 0 && !trouves.includes(d)) trouves.push(d);
  }
  const absents = prevus.length - trouves.length;
  let complement: Deal[] = [];
  if (trouves.length < minimum) {
    const deja = new Set(trouves.map((d) => d.id));
    complement = catalogue
      .filter((d) => !deja.has(d.id) && d.image_url && Number(d.sale_price) > 0 && (Number(d.discount_percent) || 0) >= 25
        && (Number(d.discount_percent) || 0) <= 80 && dansLeTheme(d, v.theme))
      .sort((a, b) => (Number(marquePhare(b)) - Number(marquePhare(a))) || (scoreOffre(b) - scoreOffre(a)))
      .slice(0, Math.max(0, 6 - trouves.length));
  }
  return { trouves, absents, complement, sansListe: prevus.length === 0 };
}

const MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
/** « 17 décembre » à partir de « 2026-12-17 ». */
export function dateCourte(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || "");
  if (!m) return "";
  return `${Number(m[3])} ${MOIS[Number(m[2]) - 1]}`;
}

/** Vidéos à montrer, dans l'ordre des thèmes ; un seul thème si l'adresse en précise un. */
export function videosAMontrer(videos: VideoDuJour[], theme?: string): VideoDuJour[] {
  const ok = videos.filter((v) => v && (THEMES_VIDEO as readonly string[]).includes(v.theme));
  const tries = [...ok].sort((a, b) => THEMES_VIDEO.indexOf(a.theme as never) - THEMES_VIDEO.indexOf(b.theme as never));
  return theme ? tries.filter((v) => v.theme === theme) : tries;
}
