// Offre terminée (02/01/2027) : ce qu'on savait d'elle, pour proposer de vraies alternatives
// sur /deal/<id> quand l'offre n'est plus dans le catalogue (lien partagé, épingle Pinterest,
// favori ancien). Source : historique des offres (branche « data »). Lecture seule, public,
// aucune donnée personnelle. Réponse : { trouvee, titre, marque, marchand, categorie, prix, prixInitial, fin }.
import { historique } from "./_lib/historique.js";

const ID = /^[\w.:-]{1,160}$/;

export default async function handler(req, res) {
  const id = String(req.query?.id || "");
  if (!ID.test(id)) return res.status(400).json({ trouvee: false });
  try {
    const h = await historique(false);
    const o = h.parId.get(id);
    res.setHeader("Cache-Control", "public, s-maxage=3600, stale-while-revalidate=86400");
    if (!o) return res.status(200).json({ trouvee: false });
    return res.status(200).json({
      trouvee: true, titre: o.titre, marque: o.marque, marchand: o.marchand, categorie: o.categorie,
      prix: o.prix, prixInitial: o.prixInitial, fin: o.jn,
    });
  } catch (e) {
    console.error("offre-terminee", e.message);
    return res.status(200).json({ trouvee: false, indisponible: true });
  }
}
