// Périodes du tableau de bord, en jours calendaires du fuseau Europe/Paris.
// Toutes les dates manipulées ici sont des chaînes "AAAA-MM-JJ" (jour de Paris),
// ce qui évite les erreurs de changement d'heure : un événement est rattaché
// au jour de Paris où il a eu lieu, puis comparé en tant que texte.

const FUSEAU = "Europe/Paris";
const fmt = new Intl.DateTimeFormat("en-CA", { timeZone: FUSEAU, year: "numeric", month: "2-digit", day: "2-digit" });

/** Jour de Paris (AAAA-MM-JJ) d'un instant (millisecondes ou Date). */
export const jourParis = (t) => fmt.format(new Date(t));

const enUTC = (j) => { const [a, m, d] = j.split("-").map(Number); return new Date(Date.UTC(a, m - 1, d)); };
const versJour = (d) => d.toISOString().slice(0, 10);

/** Ajoute n jours (n peut être négatif). */
export const ajoute = (j, n) => { const d = enUTC(j); d.setUTCDate(d.getUTCDate() + n); return versJour(d); };
/** Nombre de jours de a à b inclus. */
export const duree = (a, b) => Math.round((enUTC(b) - enUTC(a)) / 86400000) + 1;
/** Lundi de la semaine du jour j. */
export const lundi = (j) => { const js = enUTC(j).getUTCDay(); return ajoute(j, -((js + 6) % 7)); };
export const debutMois = (j) => j.slice(0, 8) + "01";
export const finMois = (j) => { const [a, m] = j.split("-").map(Number); return versJour(new Date(Date.UTC(a, m, 0))); };
const moisDecale = (j, n) => { const [a, m] = j.split("-").map(Number); return versJour(new Date(Date.UTC(a, m - 1 + n, 1))); };
export const debutTrimestre = (j) => { const [a, m] = j.split("-").map(Number); return `${a}-${String(Math.floor((m - 1) / 3) * 3 + 1).padStart(2, "0")}-01`; };
export const min = (a, b) => (a < b ? a : b);
export const max = (a, b) => (a > b ? a : b);

/**
 * Résout une période demandée par le tableau de bord.
 * code : aujourdhui | hier | j7 | j30 | j90 | semaine | mois | perso:AAAA-MM-JJ:AAAA-MM-JJ
 *        | m:AAAA-MM | t:AAAA-Tn | a:AAAA
 * Renvoie { debut, fin, enCours, precedente:{debut, fin}, regle }.
 *  - Période terminée : la précédente est la période de même nature juste avant
 *    (mois précédent, trimestre précédent…) ou de même durée (plages glissantes).
 *  - Période en cours : la précédente couvre le même nombre de jours écoulés depuis
 *    le début de la période précédente (ex. lundi→jeudi contre lundi→jeudi).
 */
export function resoudre(code, aujourdhui) {
  const t = aujourdhui;
  const glissant = (n) => {
    const debut = ajoute(t, -(n - 1));
    return { debut, fin: t, enCours: false, precedente: { debut: ajoute(debut, -n), fin: ajoute(debut, -1) }, regle: "meme_duree" };
  };
  // Période calendaire [debut, finNaturelle] dont le début de la précédente est debPrec.
  const calendaire = (debut, finNaturelle, debPrec, finPrecNaturelle) => {
    if (finNaturelle < t) return { debut, fin: finNaturelle, enCours: false, precedente: { debut: debPrec, fin: finPrecNaturelle }, regle: "periode_precedente" };
    if (debut > t) return null;
    const n = duree(debut, t);
    return { debut, fin: t, enCours: true, precedente: { debut: debPrec, fin: min(ajoute(debPrec, n - 1), finPrecNaturelle) }, regle: "jours_ecoules" };
  };

  if (code === "aujourdhui") return { debut: t, fin: t, enCours: true, precedente: { debut: ajoute(t, -1), fin: ajoute(t, -1) }, regle: "jours_ecoules" };
  if (code === "hier") { const h = ajoute(t, -1); return { debut: h, fin: h, enCours: false, precedente: { debut: ajoute(h, -1), fin: ajoute(h, -1) }, regle: "meme_duree" }; }
  if (code === "j7") return glissant(7);
  if (code === "j30") return glissant(30);
  if (code === "j90") return glissant(90);
  if (code === "semaine") { const l = lundi(t); return calendaire(l, ajoute(l, 6), ajoute(l, -7), ajoute(l, -1)); }
  if (code === "mois") { const d = debutMois(t); const p = moisDecale(d, -1); return calendaire(d, finMois(d), p, finMois(p)); }

  let m;
  if ((m = /^perso:(\d{4}-\d\d-\d\d):(\d{4}-\d\d-\d\d)$/.exec(code))) {
    let [, a, b] = m;
    if (a > b) [a, b] = [b, a];
    b = min(b, t);
    if (a > b) return null;
    const n = duree(a, b);
    return { debut: a, fin: b, enCours: false, precedente: { debut: ajoute(a, -n), fin: ajoute(a, -1) }, regle: "meme_duree" };
  }
  if ((m = /^m:(\d{4}-\d\d)$/.exec(code))) {
    const d = `${m[1]}-01`; const p = moisDecale(d, -1);
    return calendaire(d, finMois(d), p, finMois(p));
  }
  if ((m = /^t:(\d{4})-T([1-4])$/.exec(code))) {
    const d = `${m[1]}-${String((+m[2] - 1) * 3 + 1).padStart(2, "0")}-01`;
    const p = moisDecale(d, -3);
    return calendaire(d, finMois(moisDecale(d, 2)), p, finMois(moisDecale(p, 2)));
  }
  if ((m = /^a:(\d{4})$/.exec(code))) {
    const a = +m[1];
    return calendaire(`${a}-01-01`, `${a}-12-31`, `${a - 1}-01-01`, `${a - 1}-12-31`);
  }
  return null;
}

/** Choix automatique de la granularité selon la durée. */
export const granulariteAuto = (debut, fin) => { const n = duree(debut, fin); return n <= 31 ? "jour" : n <= 180 ? "semaine" : "mois"; };

/**
 * Découpe [debut, fin] en tranches jour | semaine (lundi→dimanche) | mois.
 * Les tranches aux extrémités sont rognées à la période : chaque tranche
 * indique les dates exactes qu'elle couvre.
 */
export function tranches(debut, fin, granularite) {
  const res = [];
  let d = debut;
  while (d <= fin) {
    let finNat;
    if (granularite === "semaine") finNat = ajoute(lundi(d), 6);
    else if (granularite === "mois") finNat = finMois(d);
    else finNat = d;
    const f = min(finNat, fin);
    res.push({ debut: d, fin: f });
    d = ajoute(f, 1);
  }
  return res;
}

/** Mois, trimestres et années disponibles entre deux jours (pour les sélecteurs d'historique). */
export function historiqueDisponible(premierJour, aujourdhui) {
  const mois = [], trimestres = [], annees = [];
  let d = debutMois(premierJour);
  while (d <= aujourdhui) {
    mois.push(d.slice(0, 7));
    const tq = `${d.slice(0, 4)}-T${Math.floor((+d.slice(5, 7) - 1) / 3) + 1}`;
    if (!trimestres.includes(tq)) trimestres.push(tq);
    if (!annees.includes(d.slice(0, 4))) annees.push(d.slice(0, 4));
    d = moisDecale(d, 1);
  }
  return { mois: mois.reverse(), trimestres: trimestres.reverse(), annees: annees.reverse() };
}
