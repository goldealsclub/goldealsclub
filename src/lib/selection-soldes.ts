/**
 * Sélections de la campagne soldes, toutes tirées du catalogue réel du site, sans doublon
 * d'une section à l'autre :
 *   - bannière     : les offres détourées et vérifiées en ligne avant fabrication des visuels
 *                    (public/campagne/selection-soldes.json), recoupées avec le catalogue du jour
 *                    (prix, marchand, lien) ; une offre absente du catalogue n'est plus montrée ;
 *   - vitrine      : sélection éditoriale (sneakers, vêtements, accessoires), marques et
 *                    marchands variés ;
 *   - fortes remises : remises vérifiées par le partenaire (verif = « partenaire »), les plus fortes ;
 *   - nouveautés   : offres arrivées le plus récemment dans le catalogue (champ « vu ») ;
 *   - populaires   : clics vers la boutique et favoris des 7 derniers jours (/api/populaires).
 */
import { useEffect, useState } from "react";
import type { Deal } from "./data";
import { familyOf, trendScore } from "./trending";

export type OffreDetouree = {
  id: string;
  image: string;
  ratio: number;
  attache: { x: number; y: number } | null;
  talon: "gauche" | "droite" | null;
  categorie: string | null;
  prixVerifie: boolean;
  /** Photo d'origine (pas détourée) : repli quand la sélection détourée n'est pas disponible. */
  brut?: boolean;
};

export type ArticleBanniere = { deal: Deal; detour: OffreDetouree };

let chargement: Promise<OffreDetouree[]> | null = null;
function chargerDetours(): Promise<OffreDetouree[]> {
  if (!chargement) {
    chargement = fetch("/campagne/selection-soldes.json", { cache: "no-cache" })
      .then((r) => (r.ok ? r.json() : { offres: [] }))
      .then((j) => (j.offres || []) as OffreDetouree[])
      .catch(() => []);
  }
  return chargement;
}

export function useDetours(): OffreDetouree[] {
  const [l, setL] = useState<OffreDetouree[]>([]);
  useEffect(() => {
    let ok = true;
    chargerDetours().then((x) => ok && setL(x));
    return () => { ok = false; };
  }, []);
  return l;
}

const HORS = /football|crampon|maillot de bain|chaussette|slip|boxer|culotte|brassi[eè]re|legging|collant/i;

/** Ancien prix, nouveau prix et remise cohérents (à 2 points près), remise plausible. */
export function remiseCoherente(d: Deal, max = 70): boolean {
  const s = Number(d.sale_price), o = Number(d.original_price), r = Number(d.discount_percent);
  if (!(s >= 10) || !(o > s) || !(r > 0) || r >= max) return false;
  return Math.abs((1 - s / o) * 100 - r) <= 2;
}

function eligible(d: Deal): boolean {
  return !!d.image_url && remiseCoherente(d) && (d.discount_percent ?? 0) >= 15 && !HORS.test(d.title || "");
}

export const RAYONS: { cle: string; libelle: string; test: (d: Deal, t: string) => boolean }[] = [
  { cle: "sneakers", libelle: "Sneakers", test: (d) => d.category === "sneakers" },
  { cle: "veste", libelle: "Vestes", test: (d, t) => d.category === "vestes" && !/doudoune|puffer|\bdown\b/.test(t) },
  { cle: "casquette", libelle: "Casquettes", test: (d, t) => d.category === "accessoires" && /casquette|\bcap\b|\bbob\b|bonnet/.test(t) },
  { cle: "sweat", libelle: "Sweats", test: (d) => d.category === "hoodies" },
  { cle: "doudoune", libelle: "Doudounes", test: (d, t) => d.category === "vestes" && /doudoune|puffer|\bdown\b/.test(t) },
  { cle: "sac", libelle: "Sacs", test: (d, t) => d.category === "accessoires" && /\bsac\b|sacoche|backpack|banane|tote/.test(t) },
  { cle: "t-shirt", libelle: "T-shirts", test: (d) => d.category === "t-shirts" },
  { cle: "accessoire", libelle: "Accessoires", test: (d, t) => d.category === "accessoires" && !/casquette|\bcap\b|\bbob\b|bonnet|\bsac\b|sacoche|backpack|banane|tote/.test(t) },
];

export const ONGLETS_VITRINE = [
  { cle: "selection", libelle: "La sélection" },
  { cle: "sneakers", libelle: "Sneakers" },
  { cle: "vetements", libelle: "Vêtements" },
  { cle: "accessoires", libelle: "Accessoires" },
  { cle: "remises", libelle: "Plus fortes remises" },
] as const;
export type OngletVitrine = (typeof ONGLETS_VITRINE)[number]["cle"];

const score = (d: Deal) => (trendScore(d) + 1) * (1 + (d.discount_percent ?? 0) / 100);

/** Choisit `n` offres en variant marques, marchands et modèles. */
function varier(liste: Deal[], n: number, exclus: Set<string>, { parMarque = 1, parMarchand = 2 } = {}): Deal[] {
  const res: Deal[] = [];
  const marques = new Map<string, number>(), marchands = new Map<string, number>(), familles = new Set<string>();
  for (const passe of [0, 1]) {
    for (const d of liste) {
      if (res.length >= n) return res;
      if (exclus.has(d.id) || res.includes(d)) continue;
      const m = d.brand.toLowerCase(), v = d.merchant.toLowerCase(), f = familyOf(d);
      if (familles.has(f)) continue;
      if (passe === 0 && ((marques.get(m) || 0) >= parMarque || (marchands.get(v) || 0) >= parMarchand)) continue;
      res.push(d);
      familles.add(f);
      marques.set(m, (marques.get(m) || 0) + 1);
      marchands.set(v, (marchands.get(v) || 0) + 1);
    }
  }
  return res;
}

export function selectionBanniere(deals: Deal[], detours: OffreDetouree[]): ArticleBanniere[] {
  const parId = new Map(deals.map((d) => [d.id, d]));
  return detours
    .map((detour) => ({ deal: parId.get(detour.id)!, detour }))
    .filter((a) => a.deal && remiseCoherente(a.deal, 75));
}

export function selectionVitrine(deals: Deal[], onglet: OngletVitrine, exclus: Set<string>, n = 8): Deal[] {
  const vivier = deals.filter(eligible).sort((a, b) => score(b) - score(a));
  const rayon = (cle: string) => {
    const r = RAYONS.find((x) => x.cle === cle)!;
    return vivier.filter((d) => r.test(d, (d.title || "").toLowerCase()));
  };
  if (onglet === "selection") {
    // Une vitrine composée : sneakers, vêtements et accessoires en alternance sur les étagères.
    const ordre = ["sneakers", "veste", "casquette", "sweat", "sneakers", "doudoune", "sac", "t-shirt", "sneakers", "accessoire"];
    const res: Deal[] = [];
    const pris = new Set(exclus);
    const marques = new Map<string, number>();
    for (const cle of ordre) {
      if (res.length >= n) break;
      const d = rayon(cle).find((x) => !pris.has(x.id) && (marques.get(x.brand.toLowerCase()) || 0) < 1)
        || rayon(cle).find((x) => !pris.has(x.id));
      if (!d) continue;
      res.push(d);
      pris.add(d.id);
      marques.set(d.brand.toLowerCase(), (marques.get(d.brand.toLowerCase()) || 0) + 1);
    }
    return res;
  }
  if (onglet === "sneakers") return varier(rayon("sneakers"), n, exclus);
  if (onglet === "vetements") return varier(vivier.filter((d) => ["vestes", "hoodies", "t-shirts", "pantalons"].includes(d.category)), n, exclus);
  if (onglet === "accessoires") return varier(vivier.filter((d) => d.category === "accessoires"), n, exclus, { parMarque: 2, parMarchand: 3 });
  return plusFortesRemises(deals, exclus, n);
}

/** Remises vérifiées par le partenaire, de la plus forte à la plus faible. */
export function plusFortesRemises(deals: Deal[], exclus: Set<string>, n = 4): Deal[] {
  const l = deals
    .filter((d) => d.verif === "partenaire" && eligible(d))
    .sort((a, b) => (b.discount_percent ?? 0) - (a.discount_percent ?? 0) || score(b) - score(a));
  return varier(l, n, exclus, { parMarque: 1, parMarchand: 2 });
}

/** Offres arrivées le plus récemment dans le catalogue. */
export function nouveautes(deals: Deal[], exclus: Set<string>, n = 4): Deal[] {
  const l = deals.filter((d) => d.vu && d.image_url).sort((a, b) => (b.vu! > a.vu! ? 1 : b.vu! < a.vu! ? -1 : score(b) - score(a)));
  return varier(l, n, exclus, { parMarque: 1, parMarchand: 2 });
}

/** Offres les plus cliquées et ajoutées aux favoris sur 7 jours. */
export function populaires(deals: Deal[], mesure: Map<string, { clics: number; favoris: number }>, exclus: Set<string>, n = 4): Deal[] {
  const l = deals
    .filter((d) => mesure.has(d.id) && d.image_url)
    .sort((a, b) => {
      const x = mesure.get(a.id)!, y = mesure.get(b.id)!;
      return y.clics + 2 * y.favoris - (x.clics + 2 * x.favoris);
    });
  return varier(l, n, exclus, { parMarque: 2, parMarchand: 2 });
}
