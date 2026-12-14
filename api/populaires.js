// Offres qui intéressent le plus les visiteurs : clics vers la boutique et ajouts en
// favoris des 7 derniers jours (compteurs anonymes d'Upstash, voir api/evt.js).
// Sert les compteurs « n clics cette semaine » et la rubrique « Les plus regardées » :
// des chiffres réels, jamais inventés. Aucune donnée personnelle.
import { redisDisponible, pipeline, enObjet } from "./_lib/redis.js";
import { jourParis, ajoute } from "./_lib/periodes.js";

const JOURS = 7;
const MAX = 60;

export default async function handler(req, res) {
  if (req.method !== "GET") return res.status(405).end();
  res.setHeader("Cache-Control", "public, s-maxage=1800, stale-while-revalidate=3600");
  if (!redisDisponible()) return res.status(200).json({ jours: JOURS, offres: [] });

  const auj = jourParis(Date.now());
  const jours = Array.from({ length: JOURS }, (_, i) => ajoute(auj, -i));
  try {
    const r = await pipeline([
      ...jours.map((j) => ["HGETALL", `c:${j}`]),
      ...jours.map((j) => ["HGETALL", `f:${j}`]),
    ]);
    const tot = new Map();
    const add = (o, champ) => {
      for (const [id, n] of Object.entries(o)) {
        const e = tot.get(id) || { id, clics: 0, favoris: 0 };
        e[champ] += n || 0;
        tot.set(id, e);
      }
    };
    r.slice(0, JOURS).forEach((x) => add(enObjet(x), "clics"));
    r.slice(JOURS).forEach((x) => add(enObjet(x), "favoris"));
    const offres = [...tot.values()]
      .filter((e) => e.clics + e.favoris > 0)
      .sort((a, b) => (b.clics + 2 * b.favoris) - (a.clics + 2 * a.favoris) || a.id.localeCompare(b.id))
      .slice(0, MAX);
    return res.status(200).json({ jours: JOURS, offres });
  } catch (e) {
    console.error("populaires", e.message);
    return res.status(200).json({ jours: JOURS, offres: [] });
  }
}
