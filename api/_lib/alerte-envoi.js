// Cœur de l'envoi de l'« alerte soldes » (6 janvier 2027), sans accès réseau : testable avec des
// services simulés (tests : src/test/alerte-envoi.test.ts). Branché par api/alerte-soldes.js.
//
// Chaque inscrit a son propre état (Redis, hachage « as27:etat ») :
//   en_attente → en_cours → envoye
//                         ↘ echec_temporaire (nouvel essai au passage suivant, 5 essais au plus)
//                         ↘ echec_definitif  (adresse refusée par Brevo, ou 5 échecs temporaires ;
//                                             relançable depuis l'administration)
// Un inscrit « envoye » n'est jamais renvoyé : les passages suivants (toutes les 30 à 60 min le 6 janvier)
// ne traitent que les nouveaux inscrits et les échecs, sans doublon.
import { choisirPour, profilPropre } from "../../src/lib/alerte-soldes.js";

export const ETATS = {
  ATTENTE: "en_attente",
  COURS: "en_cours",
  OK: "envoye",
  TEMP: "echec_temporaire",
  DEF: "echec_definitif",
};
export const MAX_TENTATIVES = 5;
export const TAILLE_LOT = 50;
/** Un état « en_cours » plus vieux que ça vient d'un passage interrompu : il est repris. */
export const COURS_PERIME_MS = 15 * 60 * 1000;
/** En dessous de 4 offres pour son profil, la sélection est élargie (et l'e-mail le dit). */
export const MIN_OFFRES = 4;

/** « etat;tentatives;date;detail » ↔ objet. */
export function lireEtat(brut) {
  if (!brut) return { etat: ETATS.ATTENTE, tentatives: 0, date: null, detail: "" };
  const [etat, t, date, ...reste] = String(brut).split(";");
  return { etat: Object.values(ETATS).includes(etat) ? etat : ETATS.ATTENTE, tentatives: Number(t) || 0, date: date || null, detail: reste.join(";") };
}
export const ecrireEtat = (etat, tentatives, date, detail = "") =>
  [etat, tentatives, date, String(detail).replace(/[\r\n]+/g, " ").slice(0, 160)].join(";");

/** Cet inscrit doit-il être traité par ce passage ? */
export function aTraiter(e, maintenant, { relancerDefinitifs = false } = {}) {
  if (e.etat === ETATS.OK) return false;
  if (e.etat === ETATS.DEF) return relancerDefinitifs;
  if (e.etat === ETATS.COURS) return !e.date || maintenant - Date.parse(e.date) > COURS_PERIME_MS;
  return true; // en_attente, echec_temporaire
}

/**
 * Le catalogue publié sur le site est-il celui des soldes ?
 *  - fabriqué à partir de flux téléchargés APRÈS l'ouverture (stats.json → « debut ») ;
 *  - complet (pas un catalogue tronqué par une panne de flux) ;
 *  - réellement en ligne (le fichier des offres servi par le site a le bon nombre d'offres).
 */
export function controleCatalogue(stats, { ouverture, nbOffresServies = null, minOffres = 3000 }) {
  const debut = Date.parse(String(stats?.debut || "").replace(/\+00:00$/, "Z"));
  const maj = String(stats?.maj || "");
  const offres = Number(stats?.offres) || 0;
  const base = { debut: stats?.debut || null, maj: maj || null, offres };
  if (!Number.isFinite(debut)) return { ...base, ok: false, raison: "catalogue sans date de fabrication (ancien format)" };
  if (debut < ouverture) return { ...base, ok: false, raison: "catalogue fabriqué avant l'ouverture des soldes" };
  if (offres < minOffres) return { ...base, ok: false, raison: `catalogue incomplet (${offres} offres)` };
  if (nbOffresServies !== null && Math.abs(nbOffresServies - offres) > Math.max(50, offres * 0.02)) {
    return { ...base, ok: false, raison: `le site sert encore un autre catalogue (${nbOffresServies} offres au lieu de ${offres})` };
  }
  return { ...base, ok: true, raison: "" };
}

/**
 * Sélection d'un inscrit. Quand son profil donne moins de 4 offres (pointure rare, marques peu
 * soldées), on élargit pas à pas — sans ses marques, puis sans taille, puis tous genres — et on le
 * lui dit dans l'e-mail (niveau de repli). Jamais d'inscrit ignoré en silence.
 */
export function selectionAvecRepli(profil, deals) {
  const p = profilPropre(profil);
  const essais = [
    p,
    { ...p, marques: [] },
    { ...p, marques: [], pointure: "", taille: "" },
    { genre: "tous", marques: [], pointure: "", taille: "" },
  ];
  let meilleure = [];
  for (let niveau = 0; niveau < essais.length; niveau++) {
    const offres = choisirPour(essais[niveau], deals);
    if (offres.length >= MIN_OFFRES) {
      if (niveau === 0) return { offres, repli: 0 };
      // Compléter : d'abord ce qui correspond au profil, puis la sélection élargie.
      const ids = new Set(meilleure.map((d) => d.id));
      return { offres: [...meilleure, ...offres.filter((d) => !ids.has(d.id))].slice(0, 10), repli: niveau };
    }
    if (offres.length > meilleure.length) meilleure = offres;
  }
  return { offres: meilleure, repli: meilleure.length ? 3 : -1 };
}

/** Erreur passagère (réessayer plus tard) ou refus définitif de cette adresse ? */
export const erreurTemporaire = (statut) => !statut || statut === 429 || statut >= 500;

/**
 * Un passage d'envoi. `envoyerLot(versions)` renvoie { ok, statut, detail } (statut 0 = réseau).
 * `enregistrer(majEtats)` est appelé avant chaque lot (états « en_cours ») et après (résultat),
 * pour qu'une interruption ne fasse ni perte ni doublon.
 * Le passage s'arrête dès qu'une erreur passagère survient (le suivant reprendra) ou quand le
 * budget de temps est écoulé (traitement partiel : le reste attend le passage suivant).
 */
export async function passageEnvoi({
  contacts, deals, etats, construire, envoyerLot, enregistrer = async () => {},
  maintenant = () => Date.now(), budgetMs = 240000, relancerDefinitifs = false,
}) {
  const debut = maintenant();
  const iso = () => new Date(maintenant()).toISOString();
  const bilan = { inscrits: contacts.length, dejaEnvoyes: 0, aTraiter: 0, envoyes: 0, echecsTemporaires: 0, echecsDefinitifs: 0, reportes: 0, replis: 0, sansOffre: 0, arret: "" };
  const file = [];
  for (const c of contacts) {
    const e = lireEtat(etats.get(c.email));
    if (e.etat === ETATS.OK) { bilan.dejaEnvoyes++; continue; }
    if (!aTraiter(e, debut, { relancerDefinitifs })) { if (e.etat === ETATS.DEF) bilan.echecsDefinitifs++; continue; }
    file.push({ c, e: relancerDefinitifs && e.etat === ETATS.DEF ? { ...e, tentatives: 0 } : e });
  }
  bilan.aTraiter = file.length;

  const echec = (x, statut, detail) => {
    const t = x.e.tentatives + 1;
    const def = !erreurTemporaire(statut) || t >= MAX_TENTATIVES;
    if (def) bilan.echecsDefinitifs++; else bilan.echecsTemporaires++;
    return ecrireEtat(def ? ETATS.DEF : ETATS.TEMP, t, iso(), `${statut || "réseau"} ${detail || ""}`.trim());
  };

  // Préparation des e-mails (sélection + repli).
  const prets = [];
  for (const x of file) {
    const a = x.c.attributes || {};
    const profil = { genre: a.ALERTE_GENRE, pointure: a.ALERTE_POINTURE, taille: a.ALERTE_TAILLE, marques: a.ALERTE_MARQUES };
    const sel = selectionAvecRepli(profil, deals);
    if (!sel.offres.length) {
      // Catalogue vide ou inutilisable : erreur passagère, on réessaiera avec le prochain catalogue.
      bilan.sansOffre++;
      const maj = new Map([[x.c.email, echec(x, 503, "aucune offre dans le catalogue")]]);
      await enregistrer(maj);
      continue;
    }
    if (sel.repli > 0) bilan.replis++;
    prets.push({ ...x, version: construire(x.c, profil, sel) });
  }

  for (let i = 0; i < prets.length; i += TAILLE_LOT) {
    if (maintenant() - debut > budgetMs) { bilan.reportes += prets.length - i; bilan.arret = "budget de temps : la suite au prochain passage"; break; }
    const lot = prets.slice(i, i + TAILLE_LOT);
    await enregistrer(new Map(lot.map((x) => [x.c.email, ecrireEtat(ETATS.COURS, x.e.tentatives, iso())])));
    const r = await envoyerLot(lot.map((x) => x.version)).catch((err) => ({ ok: false, statut: 0, detail: String(err?.message || err) }));
    const maj = new Map();
    if (r.ok) {
      for (const x of lot) maj.set(x.c.email, ecrireEtat(ETATS.OK, x.e.tentatives + 1, iso(), "accepté par Brevo"));
      bilan.envoyes += lot.length;
    } else if (erreurTemporaire(r.statut)) {
      for (const x of lot) maj.set(x.c.email, echec(x, r.statut, r.detail));
      await enregistrer(maj);
      bilan.reportes += prets.length - i - lot.length;
      bilan.arret = `erreur passagère du prestataire (${r.statut || "réseau"}) : nouvel essai au prochain passage`;
      // Les suivants restent « en attente » (non comptés comme échecs).
      break;
    } else {
      // Refus du lot (adresse invalide…) : un par un, pour ne pas pénaliser tout le lot.
      for (const x of lot) {
        const r1 = lot.length === 1 ? r : await envoyerLot([x.version]).catch((err) => ({ ok: false, statut: 0, detail: String(err?.message || err) }));
        if (r1.ok) { maj.set(x.c.email, ecrireEtat(ETATS.OK, x.e.tentatives + 1, iso(), "accepté par Brevo")); bilan.envoyes++; }
        else maj.set(x.c.email, echec(x, r1.statut, r1.detail));
      }
    }
    await enregistrer(maj);
  }
  return bilan;
}

/** Comptes par état, pour le suivi (administration). */
export function compterEtats(etatsBruts, maintenant = Date.now()) {
  const n = { envoye: 0, en_attente_ou_cours: 0, echec_temporaire: 0, echec_definitif: 0 };
  const echecs = [];
  for (const [email, brut] of etatsBruts) {
    const e = lireEtat(brut);
    if (e.etat === ETATS.OK) n.envoye++;
    else if (e.etat === ETATS.TEMP) { n.echec_temporaire++; echecs.push({ email: masquer(email), ...e }); }
    else if (e.etat === ETATS.DEF) { n.echec_definitif++; echecs.push({ email: masquer(email), ...e }); }
    else n.en_attente_ou_cours++;
  }
  void maintenant;
  return { ...n, echecs: echecs.slice(0, 50) };
}

/** a***@domaine.fr : le suivi ne montre jamais une adresse entière. */
export const masquer = (email) => String(email).replace(/^(.)[^@]*(@.*)$/, "$1***$2");
