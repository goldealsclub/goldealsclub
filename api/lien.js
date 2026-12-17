// Liens du site placés sur les réseaux sociaux : goldealsclub.com/instagram, /tiktok,
// /facebook, /youtube, /telegram (bio des profils, description du canal…).
// Chaque passage ajoute 1 au compteur du réseau pour le jour (clé l:{jour}, sans cookie
// ni identifiant, donc compté même sans consentement à la mesure d'audience), puis le
// visiteur arrive sur l'accueil avec utm_source=<réseau>, ce qui rattache aussi sa
// visite au réseau dans « D'où viennent les visiteurs ».
// Appelée via les réécritures de vercel.json.
import { redisDisponible, pipeline } from "./_lib/redis.js";
import { robot } from "./_lib/trafic.js";
import { jourParis } from "./_lib/periodes.js";

export const RESEAUX = ["instagram", "tiktok", "facebook", "youtube", "telegram"];

// Depuis le 17/12/2026, les liens des bios mènent à la page « Vu en vidéo » (/video) : le
// visiteur venu d'une vidéo y retrouve exactement les articles qu'il a vus (avant, il arrivait
// sur l'accueil ou sur Idées cadeaux et devait les chercher parmi 13 000 offres).
// La page renvoie aussi vers Idées cadeaux et les Soldes.

/** Adresse d'arrivée sur le site pour un réseau. */
export const destination = (r) => `/video?utm_source=${r}&utm_medium=social&utm_campaign=bio`;

export default async function handler(req, res) {
  const r = String(req.query?.r || "").toLowerCase();
  if (!RESEAUX.includes(r)) {
    res.setHeader("Location", "/");
    return res.status(302).end();
  }
  const ua = String(req.headers["user-agent"] || "");
  if (req.method === "GET" && !robot(ua) && redisDisponible()) {
    try {
      await pipeline([["SET", "trafic:debut", new Date().toISOString(), "NX"], ["HINCRBY", `l:${jourParis(Date.now())}`, r, 1]]);
    } catch (e) {
      console.error("lien", e.message); // le visiteur est redirigé quoi qu'il arrive
    }
  }
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Location", destination(r));
  return res.status(302).end();
}
