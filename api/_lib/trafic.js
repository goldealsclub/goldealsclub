// Mesure d'audience du site : compteurs agrégés par jour (heure de Paris), sans cookie
// ni identifiant. Aucune donnée personnelle n'est conservée : ni adresse IP, ni
// identifiant de session, ni navigateur ; seulement des totaux.
//
// Clés Redis (un jour = AAAA-MM-JJ) :
//   t:{jour}  totaux : pv (pages vues), visites, clics, favoris
//   p:{jour}  pages vues par page
//   s:{jour}  visites par source (instagram, tiktok, google…)
//   d:{jour}  visites par appareil (mobile, ordinateur)
//   c:{jour}  clics sortants par offre
//   f:{jour}  favoris ajoutés par offre
//   e:{jour}  autres événements (partage, recherche…)
//   h:{jour}  par heure de Paris : « v:HH » visites, « p:HH » pages vues, « c:HH » clics
//   l:{jour}  passages par les liens du site placés sur les réseaux (goldealsclub.com/tiktok…,
//             voir api/lien.js), comptés même sans consentement puisque rien n'est stocké chez le visiteur
//   trafic:debut  date de mise en service de la mesure
//   g:{jour}  partages réussis par offre (02/01/2027)
export const PREFIXES = ["t", "p", "s", "d", "c", "f", "e", "h", "l", "g"];

const fmtHeure = new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", hour: "2-digit", hourCycle: "h23" });
/** Heure de Paris « 00 »…« 23 ». */
export const heureParis = (t) => fmtHeure.formatToParts(new Date(t)).find((x) => x.type === "hour").value.padStart(2, "0");

const SOURCES = [
  ["instagram", /instagram\.com|^ig$|instagram/], ["tiktok", /tiktok\.com|tiktok/], ["facebook", /facebook\.com|fb\.|^fb$|facebook/],
  ["youtube", /youtube\.com|youtu\.be|youtube/], ["telegram", /t\.me|telegram/], ["pinterest", /pinterest\.|pin\.it|pinterest/], ["google", /google\./], ["bing", /bing\.com/],
  ["autres moteurs", /duckduckgo|qwant|ecosia|yahoo|search\.brave/], ["awin", /awin/],
];

/** Source d'une visite : paramètre utm_source, sinon site d'où vient le visiteur, sinon accès direct. */
export function source(utm, referrer, hoteSite = "goldealsclub.com") {
  const u = String(utm || "").toLowerCase().trim();
  // publicités payantes (utm_source=pub_instagram, pub_facebook, pub_tiktok…) : comptées à part du trafic naturel du même réseau
  if (/^pub_[a-z0-9]/.test(u)) return u.replace(/[^a-z0-9_]/g, "").slice(0, 30);
  if (u) { for (const [nom, re] of SOURCES) if (re.test(u)) return nom; return u.replace(/[^a-z0-9_.-]/g, "").slice(0, 30) || "autre"; }
  let hote = "";
  try { hote = new URL(referrer).hostname.replace(/^www\./, "").toLowerCase(); } catch { return "accès direct"; }
  if (!hote || hote.endsWith(hoteSite)) return "accès direct";
  for (const [nom, re] of SOURCES) if (re.test(hote)) return nom;
  return hote.slice(0, 40);
}

/** Appareil d'après le navigateur (non conservé) : mobile, tablette ou ordinateur. */
export const appareil = (ua) => (/ipad|tablet/i.test(ua || "") ? "tablette" : /mobi|android|iphone/i.test(ua || "") ? "mobile" : "ordinateur");

/** Robots exclus de la mesure. */
export const robot = (ua) => !ua || /bot|crawl|spider|slurp|preview|facebookexternalhit|headless|lighthouse|pingdom|monitor|curl|wget|python|node-fetch|vercel/i.test(ua);

/** Page normalisée : chemin sans paramètres, borné. */
export const page = (chemin) => {
  const p = String(chemin || "/").split(/[?#]/)[0].replace(/\/+$/, "") || "/";
  return p.slice(0, 120);
};
