// Mesure d'audience du site : pages vues, visites, sources, clics vers les marchands,
// favoris. Compteurs agrégés par jour dans Upstash Redis (voir api/_lib/trafic.js) :
// aucune donnée personnelle, aucun cookie, aucun identifiant n'est enregistré.
// Appelée par src/lib/track-pageview.ts, track-click.ts et track-event.ts.
import { redisDisponible, pipeline } from "./_lib/redis.js";
import { source, appareil, robot, page, heureParis } from "./_lib/trafic.js";
import { jourParis } from "./_lib/periodes.js";

const TYPES = new Set(["deal_view", "favorite_add", "favorite_remove", "share_open", "share_action", "merchant_redirect", "promo_code_copy", "compare_add", "search_query", "search_no_result", "filter_use", "social_follow", "soldes_tout_voir", "alerte_inscription", "alerte_cta", "alerte_formulaire", "alerte_personnaliser", "alerte_erreur", "offres_moment_cta"]);
const ID = /^[\w.:-]{1,160}$/;

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).end();
  let b = req.body;
  if (typeof b === "string") { try { b = JSON.parse(b); } catch { return res.status(400).end(); } }
  if (!b || typeof b !== "object") return res.status(400).end();
  if (!redisDisponible()) return res.status(202).json({ enregistre: false });
  const ua = String(req.headers["user-agent"] || "");
  if (robot(ua)) return res.status(204).end();

  const j = jourParis(Date.now());
  const hh = heureParis(Date.now());
  const cmds = [];
  const incr = (prefixe, champ) => cmds.push(["HINCRBY", `${prefixe}:${j}`, champ, 1]);

  if (b.type === "pv") {
    incr("t", "pv");
    incr("h", `p:${hh}`);
    incr("p", page(b.path));
    if (b.nouvelle) {
      cmds.push(["SET", "trafic:debut", new Date().toISOString(), "NX"]);
      incr("t", "visites");
      incr("h", `v:${hh}`);
      incr("s", source(b.src, b.ref));
      incr("d", appareil(ua));
      // visite arrivée par un bon plan partagé (utm_source=partage) : application d'origine
      if (String(b.src || "").toLowerCase() === "partage") {
        const med = String(b.med || "").toLowerCase().replace(/[^a-z0-9_-]/g, "").slice(0, 20) || "inconnu";
        incr("e", `visite_partage:${med}`);
      }
    }
  } else if (b.type === "click") {
    if (!ID.test(String(b.deal_id || ""))) return res.status(400).end();
    incr("t", "clics");
    incr("h", `c:${hh}`);
    incr("c", b.deal_id);
    // clics sortants par source de la visite (pub_instagram, instagram, google…), pour comparer pubs et trafic naturel
    if (b.src) incr("e", `clic_source:${source(b.src, null)}`);
  } else if (TYPES.has(b.type)) {
    if (b.type === "favorite_add" && ID.test(String(b.deal_id || ""))) { incr("t", "favoris"); incr("f", b.deal_id); }
    else incr("e", b.type);
    // rubrique « Vus dans notre pub » : vues et clics par emplacement (1 = offre vedette, 2 à 5 = les autres offres)
    const m = b.metadata && typeof b.metadata === "object" ? b.metadata : {};
    const emplacement = String(m.source || "");
    if ((b.type === "deal_view" || b.type === "merchant_redirect") && /^vus_dans_notre_pub_\d(_alternative)?$/.test(emplacement)) {
      incr("e", `${b.type}:${emplacement}`);
    }
    // entonnoir de l'alerte soldes (clic sur le bouton → formulaire vu → inscription / erreur) par source de la visite
    // + intentions par source : offres du moment, fiches produit, favoris
    if (/^(alerte_(inscription|cta|formulaire|erreur)|offres_moment_cta|deal_view|favorite_add)$/.test(b.type) && m.src) incr("e", `${b.type}:${source(m.src, null)}`);
    // « Voir les offres du moment » par emplacement (devanture, menu, confirmation…)
    if (b.type === "offres_moment_cta") {
      const ou = String(m.emplacement || "").toLowerCase().replace(/[^a-z0-9_]/g, "").slice(0, 30);
      if (ou) incr("e", `offres_moment_cta@${ou}`);
    }
    // clics par boutique partenaire
    if (b.type === "merchant_redirect" && m.merchant) {
      const boutique = String(m.merchant).toLowerCase().replace(/\s+(eu|fr|france|de|uk)$/, "").replace(/[^a-z0-9 .-]/g, "").trim().slice(0, 40);
      if (boutique) incr("e", `clic_boutique:${boutique}`);
    }
    // clics vers les boutiques (02/01/2027) : par réseau d'affiliation, zone de la carte (photo, titre,
    // prix, bouton), emplacement dans le site, appareil et campagne. Valeurs réduites à une liste
    // courte de caractères : aucune donnée personnelle, nombre de clés borné.
    if (b.type === "merchant_redirect") {
      const court = (v, n = 30) => String(v || "").toLowerCase().replace(/[^a-z0-9_-]/g, "").slice(0, n);
      const reseau = court(m.reseau, 20);
      const zone = court(m.zone, 12);
      const ou = court(m.source, 40);
      const app = court(m.appareil, 12) || appareil(ua);
      const campagne = court(m.campagne, 40);
      if (reseau) incr("e", `clic_reseau:${reseau}`);
      if (zone) incr("e", `clic_zone:${zone}`);
      if (ou) incr("e", `clic_emplacement:${ou}`);
      if (app) incr("e", `clic_appareil:${app}`);
      if (campagne) incr("e", `clic_campagne:${campagne}`);
    }
    // Partages (02/01/2027) : ouvertures de la fenêtre par emplacement, actions par application,
    // copies réussies / échouées (une copie échouée n'est jamais comptée comme un partage),
    // offres les plus partagées (préfixe « g »). L'application n'est connue que si la personne
    // choisit un bouton dédié ; le partage natif du téléphone reste « natif ».
    if (b.type === "share_open" || b.type === "share_action") {
      const court = (v, n = 24) => String(v || "").toLowerCase().replace(/[^a-z0-9_-]/g, "").slice(0, n);
      const ou = court(m.emplacement, 30);
      if (b.type === "share_open") { if (ou) incr("e", `partage_ouverture@${ou}`); }
      else {
        const canal = court(m.channel, 20) || "inconnu";
        const action = court(m.action, 24);
        if (m.ok === false) { incr("e", `partage_erreur:${canal}`); }
        else {
          incr("e", `partage:${canal}`);
          if (action) incr("e", `partage_action:${action}`);
          if (ou) incr("e", `partage@${ou}`);
          if (ID.test(String(b.deal_id || ""))) incr("g", b.deal_id);
        }
      }
    }
  } else return res.status(400).end();

  try {
    await pipeline(cmds);
    return res.status(204).end();
  } catch (e) {
    console.error("evt", e.message);
    return res.status(500).json({ enregistre: false });
  }
}
