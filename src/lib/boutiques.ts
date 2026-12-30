/**
 * Boutiques partenaires (marchands) — à ne pas confondre avec les marques.
 * Snipes la boutique vend Nike, adidas, Puma… ; Snipes la marque n'est qu'une dizaine d'articles.
 * La page /boutique/:slug montre tout ce que vend une boutique, toutes marques confondues.
 */
import type { Deal } from "@/lib/data";

/** « Snipes EU » → « Snipes », « JD Sports FR » → « JD Sports ». */
export const nomBoutique = (m: string | null | undefined) => (m || "").replace(/\s+(FR|EU|UK|DE|France)$/i, "").trim();

/** « JD Sports FR » → « jd-sports », « Dr. Martens FR » → « dr-martens ». */
export const slugBoutique = (m: string | null | undefined) =>
  nomBoutique(m).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

export const lienBoutique = (m: string) => `/boutique/${slugBoutique(m)}`;

/** Offres vendues par une boutique (toutes marques). */
export const offresBoutique = (deals: Deal[], slug: string) => deals.filter((d) => slugBoutique(d.merchant) === slug);

/** Boutiques présentes dans le catalogue, avec leur nombre d'offres (de la plus fournie à la moins fournie). */
export function listeBoutiques(deals: Pick<Deal, "merchant">[]): { nom: string; slug: string; n: number }[] {
  const m = new Map<string, { nom: string; slug: string; n: number }>();
  for (const d of deals) {
    const slug = slugBoutique(d.merchant);
    if (!slug) continue;
    const e = m.get(slug) || { nom: nomBoutique(d.merchant), slug, n: 0 };
    e.n++;
    m.set(slug, e);
  }
  return [...m.values()].sort((a, b) => b.n - a.n);
}

/** Nom comparable (casse, accents, ponctuation) : « jd sports » = « JD Sports ». */
export const normaliserNom = (s: string) => (s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
