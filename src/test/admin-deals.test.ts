import { describe, it, expect } from "vitest";
import { resoudre, tranches, jourParis, historiqueDisponible } from "../../api/_lib/periodes.js";
import { decoderHistorique, indexerEvenements, lireRequete, calculer } from "../../api/_lib/deals-core.js";

/* ------------------------------------------------------------------ */
/* Périodes                                                            */
/* ------------------------------------------------------------------ */
describe("périodes (Europe/Paris)", () => {
  it("rattache un instant au bon jour de Paris, heure d'hiver et d'été", () => {
    expect(jourParis(Date.parse("2026-12-03T22:59:00Z"))).toBe("2026-12-03");
    expect(jourParis(Date.parse("2026-12-03T23:00:00Z"))).toBe("2026-12-04"); // minuit à Paris (UTC+1)
    expect(jourParis(Date.parse("2026-07-14T21:59:00Z"))).toBe("2026-07-14");
    expect(jourParis(Date.parse("2026-07-14T22:00:00Z"))).toBe("2026-07-15"); // minuit à Paris (UTC+2)
  });

  it("plages glissantes : même durée juste avant", () => {
    expect(resoudre("j7", "2026-12-04")).toMatchObject({ debut: "2026-11-28", fin: "2026-12-04", precedente: { debut: "2026-11-21", fin: "2026-11-27" } });
    expect(resoudre("hier", "2026-12-04")).toMatchObject({ debut: "2026-12-03", fin: "2026-12-03", precedente: { debut: "2026-12-02", fin: "2026-12-02" } });
  });

  it("semaine en cours : comparée aux mêmes jours écoulés de la semaine précédente", () => {
    // 4 décembre 2026 = vendredi
    expect(resoudre("semaine", "2026-12-04")).toMatchObject({ debut: "2026-11-30", fin: "2026-12-04", enCours: true, precedente: { debut: "2026-11-23", fin: "2026-11-27" } });
  });

  it("mois en cours : mêmes jours écoulés, rognés à la fin du mois précédent", () => {
    expect(resoudre("mois", "2026-12-04")).toMatchObject({ debut: "2026-12-01", fin: "2026-12-04", precedente: { debut: "2026-11-01", fin: "2026-11-04" } });
    expect(resoudre("mois", "2027-03-31")).toMatchObject({ precedente: { debut: "2027-02-01", fin: "2027-02-28" } });
  });

  it("mois, trimestre, année terminés : période précédente complète", () => {
    expect(resoudre("m:2026-11", "2026-12-04")).toMatchObject({ debut: "2026-11-01", fin: "2026-11-30", enCours: false, precedente: { debut: "2026-10-01", fin: "2026-10-31" } });
    expect(resoudre("t:2026-T3", "2026-12-04")).toMatchObject({ debut: "2026-07-01", fin: "2026-09-30", precedente: { debut: "2026-04-01", fin: "2026-06-30" } });
    expect(resoudre("t:2026-T4", "2026-12-04")).toMatchObject({ debut: "2026-10-01", fin: "2026-12-04", enCours: true, precedente: { debut: "2026-07-01", fin: "2026-09-03" } });
    expect(resoudre("a:2026", "2026-12-04")).toMatchObject({ debut: "2026-01-01", fin: "2026-12-04", enCours: true });
  });

  it("plage personnalisée : bornes remises dans l'ordre et limitées à aujourd'hui", () => {
    expect(resoudre("perso:2026-12-10:2026-12-01", "2026-12-04")).toMatchObject({ debut: "2026-12-01", fin: "2026-12-04", precedente: { debut: "2026-11-27", fin: "2026-11-30" } });
    expect(resoudre("perso:2027-01-01:2027-01-05", "2026-12-04")).toBeNull();
  });

  it("90 jours en semaines : tranches contiguës, extrémités rognées", () => {
    const p = resoudre("j90", "2026-12-04");
    const t = tranches(p.debut, p.fin, "semaine");
    expect(t[0].debut).toBe(p.debut);
    expect(t[t.length - 1].fin).toBe(p.fin);
    for (let i = 1; i < t.length; i++) expect(Date.parse(t[i].debut) - Date.parse(t[i - 1].fin)).toBe(86400000);
    expect(t.length).toBe(14);
  });

  it("historique disponible : mois, trimestres, années", () => {
    expect(historiqueDisponible("2026-11-15", "2027-01-03")).toEqual({ mois: ["2027-01", "2026-12", "2026-11"], trimestres: ["2027-T1", "2026-T4"], annees: ["2027", "2026"] });
  });
});

/* ------------------------------------------------------------------ */
/* Historique synthétique                                              */
/* ------------------------------------------------------------------ */
const min = (iso: string) => Math.floor(Date.parse(iso) / 60000);
// [id, titre, marque, marchand, catégorie, prix initial, prix, remise, vu_1, vu_n, ini]
const brut: [string, string, string, string, string, number, number, number, string, string, number][] = [
  ["awin-1-100", "Air Max 90", "Nike", "Snipes EU", "sneakers", 140, 70, 50, "2026-12-02T03:00Z", "2026-12-04T03:00Z", 1], // présente au 1er relevé
  ["awin-1-101", "Dunk Low", "Nike", "Snipes EU", "sneakers", 110, 77, 30, "2026-12-03T03:00Z", "2026-12-04T03:00Z", 0],
  ["awin-2-101", "Dunk Low", "Nike", "JD Sports FR", "sneakers", 110, 55, 50, "2026-12-03T03:00Z", "2026-12-04T03:00Z", 0], // même produit, autre marchand
  ["awin-2-200", "Hoodie", "Adidas", "JD Sports FR", "hoodies", 60, 24, 60, "2026-12-03T23:30Z", "2026-12-03T23:30Z", 0], // 00h30 à Paris le 4
  ["awin-3-300", "Tee", "Kappa", "Kappa FR", "t-shirts", 30, 24, 20, "2026-12-04T03:00Z", "2026-12-04T03:00Z", 0],
];
const doc = {
  version: 2, debut: min("2026-12-02T03:00Z"), maj: min("2026-12-04T03:00Z"), releves: 3,
  colonnes: ["id", "ids", "cle", "titre", "marque", "marchand", "categorie", "prix_initial", "prix", "remise", "lien", "vu_1", "vu_n", "ini"],
  marques: ["ADIDAS", "Adidas", "Kappa", "Nike"], marchands: ["JD Sports FR", "Kappa FR", "Snipes EU"], categories: ["hoodies", "sneakers", "t-shirts"],
  offres: [] as unknown[],
};
doc.offres = brut.map(([id, t, m, d, c, pi, p, r, v1, vn, ini]) => [id, id === "awin-1-101" ? "awin-1-101 awin-1-102" : id, d + "|" + id, t, doc.marques.indexOf(m), doc.marchands.indexOf(d), doc.categories.indexOf(c), pi, p, r, "ex.com/" + id, min(v1), min(vn), ini]);
// Une même marque écrite autrement : regroupée.
doc.offres.push(["awin-3-301", "awin-3-301", "Kappa FR|301", "Polo", doc.marques.indexOf("ADIDAS"), doc.marchands.indexOf("Kappa FR"), doc.categories.indexOf("t-shirts"), 40, 20, 50, "ex.com/301", min("2026-12-02T03:00Z"), min("2026-12-02T03:00Z"), 1]);
const H = decoderHistorique(doc);
const SANS_EV = { disponible: false, raison: "collecte_non_configuree" };
const AVEC_EV = {
  disponible: true, debut: "2026-12-03",
  clics: indexerEvenements([
    { deal_id: "awin-1-101", jour: "2026-12-03", n: 2 }, { deal_id: "awin-1-102", jour: "2026-12-04", n: 1 }, // deux tailles, une offre
    { deal_id: "awin-2-101", jour: "2026-12-04", n: 4 }, { deal_id: "banniere-coupe-du-monde", jour: "2026-12-04", n: 3 },
  ]),
  favoris: indexerEvenements([{ deal_id: "awin-2-200", jour: "2026-12-04", n: 1 }]),
};
const AUJ = "2026-12-04";
const run = (q: Record<string, string>, ev: unknown = AVEC_EV) => calculer(H, ev, lireRequete(q), AUJ);

describe("comptage des nouvelles offres", () => {
  it("n'inclut pas les offres du premier relevé et compte un produit chez deux marchands comme deux offres", () => {
    const r = run({ periode: "perso:2026-12-03:2026-12-04" });
    expect(r.kpi.nouveaux.valeur).toBe(4);
    const ids = run({ periode: "perso:2026-12-03:2026-12-04", detail: "nouveaux" }).detail.lignes.map((l: { id: string }) => l.id);
    expect(ids).toContain("awin-1-101");
    expect(ids).toContain("awin-2-101");
    expect(ids).not.toContain("awin-1-100");
  });

  it("rattache la détection au jour de Paris (00h30 le 4 = le 4)", () => {
    const r = run({ periode: "aujourdhui", granularite: "jour" });
    expect(r.kpi.nouveaux.valeur).toBe(2); // hoodie + tee
  });

  it("jour du premier relevé et périodes antérieures : non mesuré (null), pas zéro", () => {
    expect(run({ periode: "perso:2026-12-02:2026-12-02" }).kpi.nouveaux.valeur).toBeNull();
    expect(run({ periode: "m:2026-11" }).kpi.nouveaux.valeur).toBeNull();
    expect(run({ periode: "m:2026-11" }).kpi.nouveaux.mesure).toBe("aucune");
  });

  it("période mesurée sans activité : zéro réel", () => {
    const r = run({ periode: "aujourdhui", marques: "Puma" });
    expect(r.kpi.nouveaux).toMatchObject({ valeur: 0, mesure: "complete" });
    expect(r.kpi.remiseMediane.valeur).toBeNull(); // aucune offre : pas de médiane
  });
});

describe("comparaisons", () => {
  it("compare au jour précédent quand il est mesuré", () => {
    const r = run({ periode: "aujourdhui" });
    expect(r.kpi.nouveaux).toMatchObject({ valeur: 2, precedente: 2, comparable: true });
  });
  it("pas de comparaison si la période précédente n'est pas entièrement mesurée", () => {
    const r = run({ periode: "j7" });
    expect(r.kpi.nouveaux.comparable).toBe(false);
    expect(r.kpi.nouveaux.precedente).toBeNull();
    expect(r.kpi.nouveaux.mesure).toBe("partielle");
  });
});

describe("filtres combinés et cohérence chiffre / détail", () => {
  const q = { periode: "perso:2026-12-03:2026-12-04", marques: "Nike", marchands: "Snipes EU|JD Sports FR", remiseMin: "40" };
  it("combine marque + marchands + remise minimale", () => {
    const r = run(q);
    expect(r.filtresActifs).toBe(true);
    expect(r.kpi.nouveaux.valeur).toBe(1); // Dunk Low chez JD à -50 %
    expect(r.kpi.clics.valeur).toBe(4); // les clics sur offres hors filtres et la bannière sont exclus
  });

  it("chaque KPI cliquable correspond exactement à son détail", () => {
    for (const portee of ["nouvelles", "actives"]) {
      for (const filtres of [{}, q, { categories: "sneakers", prixMax: "60" }]) {
        const base = { periode: "j7", portee, ...filtres };
        const r = run(base);
        const d = (detail: string, detailValeur = "") => run({ ...base, detail, detailValeur }).detail;
        if (r.kpi.nouveaux.valeur != null) expect(d("nouveaux").total).toBe(r.kpi.nouveaux.valeur);
        expect(d("base").total).toBe(r.kpi.offres.valeur);
        expect(d("remise50").total).toBe(r.kpi.remise50.valeur);
        expect(d("clics").somme.clics).toBe(r.kpi.clics.valeur);
        expect(d("favoris").somme.favoris).toBe(r.kpi.favoris.valeur);
        for (const m of r.classements.marques.lignes) expect(d("marque", m.nom).total).toBe(m.offres);
        for (const m of r.classements.marchands.lignes) expect(d("marchand", m.nom).total).toBe(m.offres);
        for (const t of r.serie) if (t.nouveaux != null) expect(d("tranche", `${t.debut}:${t.fin}`).total).toBe(t.nouveaux);
        expect(r.serie.reduce((s: number, t: { nouveaux: number | null }) => s + (t.nouveaux || 0), 0)).toBe(r.kpi.nouveaux.valeur || 0);
      }
    }
  });

  it("offres en ligne : Nike chez deux marchands", () => {
    const r = run({ periode: "j30", portee: "actives", marques: "Nike" });
    const noms = r.classements.marchands.lignes.map((l: { nom: string }) => l.nom).sort();
    expect(noms).toEqual(["JD Sports FR", "Snipes EU"]);
    expect(r.kpi.offres.valeur).toBe(3);
    expect(r.kpi.marchands.valeur).toBe(2);
  });

  it("un clic sur une offre inconnue de l'historique reste visible dans le détail", () => {
    const d = run({ periode: "aujourdhui", detail: "clics" }).detail;
    expect(d.lignes.map((l: { id: string }) => l.id)).toContain("banniere-coupe-du-monde");
    expect(d.somme.clics).toBe(8);
  });
});

describe("tailles et marques", () => {
  it("les clics sur deux tailles d'une offre sont regroupés sur une seule ligne", () => {
    const d = run({ periode: "perso:2026-12-03:2026-12-04", detail: "clics" }).detail;
    const l = d.lignes.filter((x: { id: string }) => x.id === "awin-1-101");
    expect(l).toHaveLength(1);
    expect(l[0].clics).toBe(3);
    expect(d.lignes.some((x: { id: string }) => x.id === "awin-1-102")).toBe(false);
  });
  it("ADIDAS et Adidas forment une seule marque", () => {
    const r = run({ periode: "j7", portee: "actives" });
    const noms = r.classements.marques.lignes.map((l: { nom: string }) => l.nom);
    expect(noms.filter((n: string) => n.toLowerCase() === "adidas")).toHaveLength(1);
    expect(r.options.marques.find((m: { nom: string }) => m.nom.toLowerCase() === "adidas").n).toBe(2);
  });
});

describe("clics et favoris non collectés", () => {
  it("valeurs null (indisponible), jamais zéro", () => {
    const r = run({ periode: "j7" }, SANS_EV);
    expect(r.kpi.clics.valeur).toBeNull();
    expect(r.kpi.favoris.valeur).toBeNull();
    expect(r.mesures.evenements.disponible).toBe(false);
    expect(r.serie.every((t: { clics: number | null }) => t.clics === null)).toBe(true);
  });
});

describe("recherche, tri et pagination du détail", () => {
  it("recherche sans changer le total de référence", () => {
    const d = run({ periode: "perso:2026-12-03:2026-12-04", recherche: "dunk" }).detail;
    expect(d.total).toBe(4);
    expect(d.apresRecherche).toBe(2);
  });
  it("tri par remise puis par récence", () => {
    const r1 = run({ periode: "perso:2026-12-03:2026-12-04", tri: "remise" }).detail.lignes.map((l: { remise: number }) => l.remise);
    expect(r1).toEqual([...r1].sort((a, b) => b - a));
    const r2 = run({ periode: "perso:2026-12-03:2026-12-04", tri: "recence" }).detail.lignes.map((l: { detecte: string }) => l.detecte);
    expect(r2).toEqual([...r2].sort().reverse());
  });
});
