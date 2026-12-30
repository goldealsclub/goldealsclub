// Fraîcheur du catalogue des soldes : un seul contrôle, utilisé par l'envoi de l'alerte e-mail
// (api/_lib/alerte-envoi.js) et par la vitrine du site le 6 janvier (src/lib/catalogue-soldes.ts).

/** En dessous, le catalogue est considéré comme tronqué (panne de flux partenaires). */
export const MIN_OFFRES_CATALOGUE = 3000;

/**
 * Le catalogue publié sur le site est-il celui des soldes ?
 *  - fabriqué à partir de flux téléchargés APRÈS l'ouverture (stats.json → « debut ») ;
 *  - complet (pas un catalogue tronqué par une panne de flux) ;
 *  - réellement en ligne (le fichier des offres servi par le site a le bon nombre d'offres).
 */
export function controleCatalogue(stats, { ouverture, nbOffresServies = null, minOffres = MIN_OFFRES_CATALOGUE }) {
  const debut = Date.parse(String(stats?.debut || "").replace(/\+00:00$/, "Z"));
  const maj = String(stats?.maj || "");
  const offres = Number(stats?.offres) || 0;
  const base = { debut: stats?.debut || null, maj: maj || null, offres };
  if (!Number.isFinite(debut)) return { ...base, ok: false, raison: "catalogue sans date de fabrication (ancien format)" };
  if (debut < ouverture) return { ...base, ok: false, raison: "catalogue fabriqué avant l'ouverture des soldes" };
  if (offres < minOffres) return { ...base, ok: false, raison: `catalogue incomplet (${offres} offres)` };
  // Nombre exact d'offres servies (catalogue compacté au déploiement), quand stats.json le donne ; sinon tolérance de 2 %.
  const servies = Number(stats?.offres_servies) || 0;
  if (nbOffresServies !== null && (servies ? nbOffresServies !== servies : Math.abs(nbOffresServies - offres) > Math.max(50, offres * 0.02))) {
    return { ...base, ok: false, raison: `le site sert encore un autre catalogue (${nbOffresServies} offres au lieu de ${servies || offres})` };
  }
  return { ...base, ok: true, raison: "" };
}

