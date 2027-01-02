/**
 * « Vus dans notre pub » : les offres de la publicité des soldes (épisode 2 « C'est parti pour les soldes ! »).
 *
 * Une seule configuration pour la vidéo et le site : public/campagne/pub-soldes.json
 * (identifiants du catalogue, photos détourées de la vidéo, prix montrés dans la pub).
 * Le site ne recopie aucun prix : il retrouve chaque offre dans le catalogue du jour par son
 * identifiant et affiche le prix réel. La référence de la pub sert seulement à repérer un écart :
 *   - « ok »            : même prix que dans la pub ;
 *   - « baisse »        : moins cher que dans la pub (on affiche le nouveau prix) ;
 *   - « hausse »        : plus cher que dans la pub (prix réel affiché, la pub est à mettre à jour) ;
 *   - « indisponible »  : plus au catalogue (carte grisée, alternatives proposées, jamais l'ancien prix).
 */
import { trouverOffrePub } from "@/lib/pub-correspondance.js";
import { useEffect, useState } from "react";
import type { Deal } from "./data";

export type OffrePub = {
  id: string;
  /** début d'identifiant stable du produit, quand le flux change la fin de l'identifiant chaque nuit
   *  (Puma : « awin-D17002-404486_09_ » + code EAN d'une pointure qui varie) */
  cle?: string;
  role: "vedette" | "offre";
  /** photo détourée utilisée dans la vidéo */
  image: string;
  /** marque et modèle tels qu'ils sont dits et montrés dans la pub */
  marque: string;
  nom: string;
  boutique: string;
  /** prix montrés dans la pub (référence, pas affichés tels quels) */
  prix: number;
  ancien: number;
  /** données de la vidéo (catégorie du produit montré) */
  video?: { categorie?: string };
};

export type ConfigPub = {
  campagne: string;
  titre: string;
  /** début de la diffusion (heure de Paris) : la rubrique n'apparaît qu'à partir de là */
  debut: string;
  offres: OffrePub[];
};

export type EtatOffrePub = "ok" | "baisse" | "hausse" | "indisponible";
export type LignePub = { pub: OffrePub; deal: Deal | null; etat: EtatOffrePub; alternatives: Deal[] };

let chargement: Promise<ConfigPub | null> | null = null;
function charger(): Promise<ConfigPub | null> {
  if (!chargement) {
    chargement = fetch("/campagne/pub-soldes.json", { cache: "no-cache" })
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null);
  }
  return chargement;
}

export function useConfigPub(): ConfigPub | null {
  const [c, setC] = useState<ConfigPub | null>(null);
  useEffect(() => {
    let ok = true;
    charger().then((x) => ok && setC(x));
    return () => { ok = false; };
  }, []);
  return c;
}

const centimes = (n: number) => Math.round(Number(n) * 100);

/** Remise calculée sur les prix affichés (jamais un pourcentage qui ne correspond pas aux prix). */
/**
 * Prix de référence non fiables pour la vitrine de la pub (02/01/2027). Puma FR (flux Awin D17002) :
 * le prix barré du flux change d'une nuit à l'autre (Caven III : 53 € le 01/01, 56 € le 02/01) et ne
 * correspond pas à celui affiché sur puma.com (65 €) — cause : le flux transmet un prix de référence
 * propre à Puma, différent du prix barré du site. Tant que ce n'est pas confirmé : prix de vente seul,
 * ni prix barré ni pourcentage.
 */
export const REFERENCES_INCERTAINES: { prefixe: string; raison: string }[] = [
  { prefixe: "awin-D17002-", raison: "Prix de référence Puma FR variable et différent de puma.com" },
];
export const referenceIncertaine = (id: string | null | undefined) => REFERENCES_INCERTAINES.find((r) => String(id || "").startsWith(r.prefixe)) || null;

export function remiseAffichee(prix: number, ancien: number, id?: string | null): number | null {
  if (id && referenceIncertaine(id)) return null;
  if (!(prix > 0) || !(ancien > prix)) return null;
  return Math.round((1 - prix / ancien) * 100);
}

export function etatOffre(pub: OffrePub, deal: Deal | null): EtatOffrePub {
  if (!deal || !(Number(deal.sale_price) > 0)) return "indisponible";
  const ecart = centimes(Number(deal.sale_price)) - centimes(pub.prix);
  return ecart === 0 ? "ok" : ecart < 0 ? "baisse" : "hausse";
}

const norme = (t: string) => String(t || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

/**
 * Alternatives à une offre épuisée ou devenue plus chère : même marque et même catégorie d'abord, puis
 * même marque, les plus fortes remises. `prixMax` : seulement des offres pas plus chères que dans la pub.
 */
export function alternatives(pub: OffrePub, perdu: Deal | null, deals: Deal[], exclus: Set<string>, n = 2, prixMax = Infinity): Deal[] {
  const marque = norme(pub.marque);
  const cat = perdu?.category || pub.video?.categorie || null;
  const valables = deals.filter((d) => !exclus.has(d.id) && norme(d.brand) === marque && Number(d.sale_price) > 0 && Number(d.sale_price) <= prixMax && Number(d.original_price) > Number(d.sale_price));
  const tri = (l: Deal[]) => [...l].sort((a, b) => Number(b.discount_percent || 0) - Number(a.discount_percent || 0));
  const memeCat = cat ? tri(valables.filter((d) => d.category === cat)) : [];
  const reste = tri(valables.filter((d) => !memeCat.includes(d)));
  return [...memeCat, ...reste].slice(0, n);
}

/** Les offres de la pub, dans l'ordre de la vidéo, recoupées avec le catalogue du jour. */
export function lignesPub(config: ConfigPub | null, deals: Deal[]): LignePub[] {
  if (!config) return [];
  const parId = new Map(deals.map((d) => [d.id, d]));
  const trouver = (pub: OffrePub): Deal | null => trouverOffrePub(pub, deals, parId);
  const trouves = config.offres.map(trouver);
  const ids = new Set([...config.offres.map((o) => o.id), ...trouves.filter(Boolean).map((d) => (d as Deal).id)]);
  return config.offres.map((pub, i) => {
    const deal = trouves[i];
    const etat = etatOffre(pub, deal);
    // Épuisée : alternatives de la même marque. Plus chère que dans la pub : alternatives au prix de la pub au plus.
    const alt = etat === "indisponible" ? alternatives(pub, null, deals, ids) : etat === "hausse" ? alternatives(pub, deal, deals, ids, 2, pub.prix) : [];
    return { pub, deal, etat, alternatives: alt };
  });
}

/** La rubrique s'affiche à partir du début de la diffusion (ou en aperçu ?campagne=pendant). */
export function pubVisible(config: ConfigPub | null, maintenant = new Date(), apercu = false): boolean {
  if (!config) return false;
  if (apercu) return true;
  const t = Date.parse(config.debut);
  return Number.isFinite(t) && maintenant.getTime() >= t;
}
