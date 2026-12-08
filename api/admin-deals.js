// Tableau de bord « Bons plans » — fonction Vercel protégée par mot de passe.
//
// Sources :
//  - historique des offres : branche git « data » (deals-history.json.gz),
//    mis à jour chaque nuit par le workflow Catalogue quotidien ;
//  - clics sortants et favoris : compteurs anonymes dans Upstash Redis,
//    alimentés par /api/evt (voir api/_lib/trafic.js).
// Les calculs sont faits ici (api/_lib/deals-core.js) ; le navigateur ne
// reçoit que les chiffres et la page de détail demandée.
import { autorise } from "./_lib/auth.js";
import { historique } from "./_lib/historique.js";
import { lireTrafic } from "./_lib/trafic-lecture.js";
import { indexerEvenements, lireRequete, calculer } from "./_lib/deals-core.js";
import { jourParis, ajoute, tranches } from "./_lib/periodes.js";

async function evenements(forcer) {
  const aujourdhui = jourParis(Date.now());
  // Les compteurs n'existent qu'à partir de la mise en service : lecture de ces jours-là seulement.
  const premier = await lireTrafic([], forcer);
  if (!premier.disponible) return { disponible: false, raison: premier.raison };
  if (!premier.debut) return { disponible: false, raison: "aucune_donnee" };
  const jours = tranches(premier.debut, aujourdhui, "jour").map((t) => t.debut);
  const { disponible, raison, donnees, debut, misEnService } = await lireTrafic(jours, forcer);
  if (!disponible) return { disponible, raison };
  const lignes = (pre) => Object.entries(donnees).flatMap(([jour, v]) => Object.entries(v[pre] || {}).map(([deal_id, n]) => ({ deal_id, jour, n })));
  // Le jour de mise en service n'est mesuré qu'en partie : le suivi complet commence le lendemain.
  return { disponible: true, debut: ajoute(debut, 1), misEnService, clics: indexerEvenements(lignes("c")), favoris: indexerEvenements(lignes("f")) };
}

export default async function handler(req, res) {
  if (!autorise(req, res)) return;
  const forcer = req.query?.refresh === "1";
  try {
    const [h, ev] = await Promise.all([historique(forcer), evenements(forcer)]);
    const out = calculer(h, ev, lireRequete(req.query || {}), jourParis(Date.now()));
    if (out.erreur) return res.status(400).json(out);
    out.mesures.evenements.misEnService = ev.misEnService || null;
    res.setHeader("Cache-Control", "no-store");
    return res.status(200).json(out);
  } catch (e) {
    console.error("admin-deals", e.message);
    return res.status(502).json({ erreur: "historique_indisponible", detail: e.message });
  }
}
