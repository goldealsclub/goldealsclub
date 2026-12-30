import { describe, it, expect, vi } from "vitest";
import { passageEnvoi, controleCatalogue, selectionAvecRepli, lireEtat, ecrireEtat, ETATS, MAX_TENTATIVES, compterEtats, masquer } from "../../api/_lib/alerte-envoi.js";

/**
 * Envoi de l'alerte soldes, avec des services SIMULÉS (aucun e-mail, aucun Redis, aucun réseau).
 * Scénarios du brief : catalogue pas à jour / à jour, inscription après un premier envoi, doublons,
 * erreurs passagères ou définitives de Brevo, reprise, traitement partiel, inscrits avec peu d'offres.
 */

const OUVERTURE = Date.parse("2027-01-06T07:00:00Z");

// Catalogue fictif : sneakers en 40 à 45 et vêtements S à XL, plusieurs marques.
const MARQUES = ["Nike", "adidas", "New Balance", "Puma", "ASICS", "Vans", "Converse", "Salomon", "Lacoste", "Timberland"];
const deals = [
  ...MARQUES.flatMap((brand, i) => [40, 41, 42, 43, 44, 45].map((p) => ({
    id: `s-${i}-${p}`, brand, title: `${brand} modèle ${p}`, category: "sneakers", gender: "homme", image_url: "x.jpg",
    sale_price: 60 + i, original_price: 120, discount_percent: 40 + i, sizes: [`EU ${p}`], merchant: "Snipes",
  }))),
  ...MARQUES.flatMap((brand, i) => ["S", "M", "L", "XL"].map((t) => ({
    id: `v-${i}-${t}`, brand, title: `${brand} veste ${t}`, category: "vestes", gender: "homme", image_url: "x.jpg",
    sale_price: 50 + i, original_price: 100, discount_percent: 30 + i, sizes: [t], merchant: "Superdry",
  }))),
];
const contact = (email: string, attrs: Record<string, string> = {}) => ({ email, attributes: { ALERTE_GENRE: "homme", ...attrs } });
const construire = (c: { email: string }, _p: unknown, sel: { offres: unknown[]; repli: number }) => ({ to: [{ email: c.email }], n: sel.offres.length, repli: sel.repli });

/** Redis simulé : un Map des états, avec l'historique des écritures. */
function redisSimule(initial: [string, string][] = []) {
  const etats = new Map<string, string>(initial);
  const ecritures: Map<string, string>[] = [];
  return { etats, ecritures, enregistrer: async (m: Map<string, string>) => { ecritures.push(new Map(m)); for (const [k, v] of m) etats.set(k, v); } };
}

describe("catalogue des soldes", () => {
  const ok = { debut: "2027-01-06T07:03:12Z", maj: "2027-01-06T08:10+00:00", offres: 16000 };
  it("catalogue de la nuit (flux lus avant 8 h) : refusé", () => {
    expect(controleCatalogue({ ...ok, debut: "2027-01-06T01:22:00Z" }, { ouverture: OUVERTURE }).ok).toBe(false);
  });
  it("ancien format sans heure de départ : refusé", () => {
    expect(controleCatalogue({ maj: "2027-01-06T09:00+00:00", offres: 16000 }, { ouverture: OUVERTURE }).ok).toBe(false);
  });
  it("catalogue tronqué (panne de flux) : refusé", () => {
    expect(controleCatalogue({ ...ok, offres: 800 }, { ouverture: OUVERTURE }).raison).toMatch(/incomplet/);
  });
  it("le site sert encore l'ancien fichier : refusé", () => {
    expect(controleCatalogue(ok, { ouverture: OUVERTURE, nbOffresServies: 14200 }).raison).toMatch(/autre catalogue/);
  });
  it("catalogue d'après 8 h, complet et en ligne : accepté", () => {
    expect(controleCatalogue(ok, { ouverture: OUVERTURE, nbOffresServies: 16000 }).ok).toBe(true);
  });
});

describe("sélection et repli (peu d'offres dans la taille)", () => {
  it("profil courant : sélection normale, sans repli", () => {
    const s = selectionAvecRepli({ genre: "homme", pointure: "42", taille: "M" }, deals);
    expect(s.repli).toBe(0);
    expect(s.offres.length).toBeGreaterThanOrEqual(4);
  });
  it("pointure introuvable : sélection élargie (repli annoncé), jamais vide", () => {
    const s = selectionAvecRepli({ genre: "homme", pointure: "48", taille: "4XL" }, deals);
    expect(s.repli).toBeGreaterThan(0);
    expect(s.offres.length).toBeGreaterThanOrEqual(4);
  });
  it("catalogue vide : aucune offre (l'envoi sera réessayé, pas d'e-mail vide)", () => {
    expect(selectionAvecRepli({ genre: "homme" }, []).offres).toHaveLength(0);
  });
});

describe("passages d'envoi (Brevo simulé)", () => {
  const t0 = Date.parse("2027-01-06T09:00:00Z");

  it("premier passage : chaque inscrit reçoit un e-mail, état « envoye »", async () => {
    const r = redisSimule();
    const envoyerLot = vi.fn(async () => ({ ok: true, statut: 201 }));
    const b = await passageEnvoi({ contacts: [contact("a@x.fr"), contact("b@x.fr")], deals, etats: r.etats, construire, envoyerLot, enregistrer: r.enregistrer, maintenant: () => t0 });
    expect(b.envoyes).toBe(2);
    expect(lireEtat(r.etats.get("a@x.fr")).etat).toBe(ETATS.OK);
    // « en_cours » écrit AVANT l'appel au prestataire (reprise sûre en cas d'interruption).
    expect(lireEtat(r.ecritures[0].get("a@x.fr")).etat).toBe(ETATS.COURS);
  });

  it("inscription à 10 h 30 après un premier envoi à 10 h : servie au passage suivant, sans doublon", async () => {
    const r = redisSimule([["a@x.fr", ecrireEtat(ETATS.OK, 1, "2027-01-06T09:00:00.000Z")]]);
    const envoyerLot = vi.fn(async (versions: { to: { email: string }[] }[]) => ({ ok: true, statut: 201, v: versions }));
    const b = await passageEnvoi({ contacts: [contact("a@x.fr"), contact("nouveau@x.fr")], deals, etats: r.etats, construire, envoyerLot, enregistrer: r.enregistrer, maintenant: () => t0 + 45 * 60000 });
    expect(b.dejaEnvoyes).toBe(1);
    expect(b.envoyes).toBe(1);
    const destinataires = envoyerLot.mock.calls.flatMap((c) => c[0].map((v: { to: { email: string }[] }) => v.to[0].email));
    expect(destinataires).toEqual(["nouveau@x.fr"]);
  });

  it("panne passagère de Brevo (503) : rien de bloqué, nouvel essai au passage suivant", async () => {
    const r = redisSimule();
    const contacts = [contact("a@x.fr"), contact("b@x.fr")];
    const b1 = await passageEnvoi({ contacts, deals, etats: r.etats, construire, envoyerLot: async () => ({ ok: false, statut: 503, detail: "Service Unavailable" }), enregistrer: r.enregistrer, maintenant: () => t0 });
    expect(b1.echecsTemporaires).toBe(2);
    expect(lireEtat(r.etats.get("a@x.fr")).etat).toBe(ETATS.TEMP);
    const b2 = await passageEnvoi({ contacts, deals, etats: r.etats, construire, envoyerLot: async () => ({ ok: true, statut: 201 }), enregistrer: r.enregistrer, maintenant: () => t0 + 30 * 60000 });
    expect(b2.envoyes).toBe(2);
    expect(lireEtat(r.etats.get("b@x.fr")).etat).toBe(ETATS.OK);
  });

  it("erreur réseau / délai dépassé : échec temporaire (jamais un verrou définitif)", async () => {
    const r = redisSimule();
    const b = await passageEnvoi({ contacts: [contact("a@x.fr")], deals, etats: r.etats, construire, envoyerLot: async () => { throw new Error("timeout"); }, enregistrer: r.enregistrer, maintenant: () => t0 });
    expect(b.echecsTemporaires).toBe(1);
    expect(lireEtat(r.etats.get("a@x.fr")).etat).toBe(ETATS.TEMP);
  });

  it(`après ${MAX_TENTATIVES} échecs passagers : échec définitif, relançable depuis l'administration`, async () => {
    const r = redisSimule([["a@x.fr", ecrireEtat(ETATS.TEMP, MAX_TENTATIVES - 1, "2027-01-06T09:00:00.000Z")]]);
    await passageEnvoi({ contacts: [contact("a@x.fr")], deals, etats: r.etats, construire, envoyerLot: async () => ({ ok: false, statut: 502 }), enregistrer: r.enregistrer, maintenant: () => t0 });
    expect(lireEtat(r.etats.get("a@x.fr")).etat).toBe(ETATS.DEF);
    // Passage programmé : laissé de côté ; relance administrateur : retraité.
    const ignore = await passageEnvoi({ contacts: [contact("a@x.fr")], deals, etats: r.etats, construire, envoyerLot: async () => ({ ok: true, statut: 201 }), enregistrer: r.enregistrer, maintenant: () => t0 });
    expect(ignore.envoyes).toBe(0);
    const relance = await passageEnvoi({ contacts: [contact("a@x.fr")], deals, etats: r.etats, construire, envoyerLot: async () => ({ ok: true, statut: 201 }), enregistrer: r.enregistrer, maintenant: () => t0, relancerDefinitifs: true });
    expect(relance.envoyes).toBe(1);
  });

  it("lot refusé (une adresse invalide) : les autres partent, seule l'adresse refusée est en échec définitif", async () => {
    const r = redisSimule();
    const envoyerLot = vi.fn(async (v: { to: { email: string }[] }[]) => (v.some((x) => x.to[0].email === "mauvaise@x") ? { ok: false, statut: 400, detail: "invalid email" } : { ok: true, statut: 201 }));
    const b = await passageEnvoi({ contacts: [contact("a@x.fr"), contact("mauvaise@x"), contact("c@x.fr")], deals, etats: r.etats, construire, envoyerLot, enregistrer: r.enregistrer, maintenant: () => t0 });
    expect(b.envoyes).toBe(2);
    expect(lireEtat(r.etats.get("mauvaise@x")).etat).toBe(ETATS.DEF);
  });

  it("passage interrompu (état « en_cours » ancien) : repris ; « en_cours » récent : laissé au passage en cours", async () => {
    const r = redisSimule([
      ["vieux@x.fr", ecrireEtat(ETATS.COURS, 0, new Date(t0 - 20 * 60000).toISOString())],
      ["recent@x.fr", ecrireEtat(ETATS.COURS, 0, new Date(t0 - 2 * 60000).toISOString())],
    ]);
    const b = await passageEnvoi({ contacts: [contact("vieux@x.fr"), contact("recent@x.fr")], deals, etats: r.etats, construire, envoyerLot: async () => ({ ok: true, statut: 201 }), enregistrer: r.enregistrer, maintenant: () => t0 });
    expect(b.envoyes).toBe(1);
    expect(lireEtat(r.etats.get("vieux@x.fr")).etat).toBe(ETATS.OK);
  });

  it("budget de temps écoulé : traitement partiel, le reste attend le passage suivant", async () => {
    const r = redisSimule();
    const contacts = Array.from({ length: 120 }, (_, i) => contact(`p${i}@x.fr`));
    let t = t0;
    const b = await passageEnvoi({ contacts, deals, etats: r.etats, construire, envoyerLot: async () => { t += 100000; return { ok: true, statut: 201 }; }, enregistrer: r.enregistrer, maintenant: () => t, budgetMs: 150000 });
    expect(b.envoyes).toBe(100);
    expect(b.reportes).toBe(20);
    const b2 = await passageEnvoi({ contacts, deals, etats: r.etats, construire, envoyerLot: async () => ({ ok: true, statut: 201 }), enregistrer: r.enregistrer, maintenant: () => t0 + 3600000 });
    expect(b2.envoyes).toBe(20);
    expect(b2.dejaEnvoyes).toBe(100);
  });

  it("catalogue vide : aucun e-mail vide, échec temporaire (réessayé avec le prochain catalogue)", async () => {
    const r = redisSimule();
    const envoyerLot = vi.fn();
    const b = await passageEnvoi({ contacts: [contact("a@x.fr")], deals: [], etats: r.etats, construire, envoyerLot, enregistrer: r.enregistrer, maintenant: () => t0 });
    expect(envoyerLot).not.toHaveBeenCalled();
    expect(b.sansOffre).toBe(1);
    expect(lireEtat(r.etats.get("a@x.fr")).etat).toBe(ETATS.TEMP);
  });

  it("suivi : comptes par état, adresses masquées", () => {
    const n = compterEtats(new Map([["a@x.fr", ecrireEtat(ETATS.OK, 1, "d")], ["bob@x.fr", ecrireEtat(ETATS.DEF, 5, "d", "400")]]));
    expect(n.envoye).toBe(1);
    expect(n.echec_definitif).toBe(1);
    expect(n.echecs[0].email).toBe("b***@x.fr");
    expect(masquer("alice@site.fr")).toBe("a***@site.fr");
  });
});
