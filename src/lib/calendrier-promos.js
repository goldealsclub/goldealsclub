// Calendrier des temps forts commerciaux (soldes, Noël), à l'heure de Paris.
// Partagé par les textes SEO (seo-text.js) et les sélections (selections.js).

const fmtJour = new Intl.DateTimeFormat("fr-CA", { timeZone: "Europe/Paris", year: "numeric", month: "2-digit", day: "2-digit" });
/** Date du jour à Paris, « AAAA-MM-JJ ». */
export const jourParis = (date = new Date()) => fmtJour.format(date);

const iso = (y, m, d) => `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
const ajouterJours = (jour, n) => {
  const t = new Date(`${jour}T12:00:00Z`);
  t.setUTCDate(t.getUTCDate() + n);
  return t.toISOString().slice(0, 10);
};
// Jour de la semaine (0 = dimanche) d'une date du calendrier.
const jourSemaine = (y, m, d) => new Date(Date.UTC(y, m - 1, d)).getUTCDay();

/**
 * Soldes d'une année, selon la règle du Code de commerce (France métropolitaine) :
 * hiver = 2e mercredi de janvier, avancé au 1er quand le 2e tombe après le 12 ;
 * été = dernier mercredi de juin, avancé à l'avant-dernier quand il tombe après le 28.
 * Quatre semaines, du mercredi 8 h au mardi soir (sauf prolongation par arrêté, voir PROLONGATIONS).
 */
export function periodeSoldes(annee, saison) {
  let debut;
  if (saison === "hiver") {
    const premier = 1 + ((3 - jourSemaine(annee, 1, 1) + 7) % 7);
    debut = premier + 7 > 12 ? premier : premier + 7;
    debut = iso(annee, 1, debut);
  } else {
    let dernier = 30 - ((jourSemaine(annee, 6, 30) - 3 + 7) % 7);
    if (dernier > 28) dernier -= 7;
    debut = iso(annee, 6, dernier);
  }
  return { saison, annee, debut, fin: ajouterJours(debut, 27 + (PROLONGATIONS[`${annee}-${saison}`] || 0)) };
}

/**
 * Prolongations exceptionnelles fixées par arrêté (jours ajoutés à la période de quatre semaines).
 * Hiver 2027 : arrêté du 22 décembre 2026 portant prolongation de la durée de la période de soldes d'hiver 2027,
 * cinq semaines au lieu de quatre, du mercredi 6 janvier 8 h au mardi 9 février inclus.
 */
const PROLONGATIONS = { "2027-hiver": 7 };

/** Soldes en cours ce jour-là (heure de Paris), sinon null. */
const fmtHeure = new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", hour: "2-digit", hourCycle: "h23" });
const heureParis = (date) => Number(fmtHeure.formatToParts(date).find((x) => x.type === "hour").value);

export function soldesEnCours(date = new Date()) {
  const jour = jourParis(date);
  const annee = Number(jour.slice(0, 4));
  for (const saison of ["hiver", "ete"]) {
    const p = periodeSoldes(annee, saison);
    // ouverture légale à 8 h le premier jour (rien d'annoncé comme « commencé » avant)
    if (jour === p.debut && heureParis(date) < 8) continue;
    if (jour >= p.debut && jour <= p.fin) return p;
  }
  return null;
}

/** Prochaines soldes (ou celles en cours). */
export function prochainesSoldes(date = new Date()) {
  const jour = jourParis(date);
  const annee = Number(jour.slice(0, 4));
  const candidates = [periodeSoldes(annee, "hiver"), periodeSoldes(annee, "ete"), periodeSoldes(annee + 1, "hiver")];
  return candidates.find((p) => jour <= p.fin);
}

/** Période des cadeaux de Noël : du 1er novembre au 24 décembre. */
export function saisonNoel(date = new Date()) {
  const md = jourParis(date).slice(5);
  return md >= "11-01" && md <= "12-24";
}

const fmtDate = new Intl.DateTimeFormat("fr-FR", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long" });
/** « mercredi 6 janvier » */
export const dateLongue = (jour) => fmtDate.format(new Date(`${jour}T12:00:00Z`));
