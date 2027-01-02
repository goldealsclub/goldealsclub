/**
 * Prix de référence non fiables (02/01/2027) : une seule règle pour la fiche, les cartes, la vitrine
 * de la pub, le message de partage, les aperçus (Open Graph, Twitter) et les données structurées.
 *
 * Puma Caven III (article 404486, flux Puma FR) : le prix barré du flux change d'une nuit à l'autre
 * (53 € le 01/01, 56 € le 02/01) et puma.com affiche 56 € comme meilleur prix des 30 derniers jours
 * et 65 € comme prix d'origine. Tant que ce n'est pas clarifié : prix de vente seul (34 €), ni prix
 * barré ni pourcentage. La règle vise l'article, pas tout le catalogue Puma.
 */
export const REFERENCES_INCERTAINES = [
  { prefixe: "awin-D17002-404486_", raison: "Prix de référence de la Puma Caven III variable dans le flux (53 € puis 56 €) et différent de puma.com (65 €)" },
];

export const referenceIncertaine = (id) => REFERENCES_INCERTAINES.find((r) => String(id || "").startsWith(r.prefixe)) || null;

/** L'offre telle qu'elle doit être affichée : sans prix barré ni remise si la référence n'est pas fiable. */
export function sansReferenceIncertaine(d) {
  if (!d || !referenceIncertaine(d.id)) return d;
  return { ...d, original_price: null, discount_percent: null, reference_incertaine: true };
}
