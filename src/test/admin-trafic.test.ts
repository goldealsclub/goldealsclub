import { describe, it, expect } from "vitest";
import { calculer, joursNecessaires } from "../../api/_lib/trafic-core.js";
import { source, appareil, robot, page } from "../../api/_lib/trafic.js";

const jourDe = (t: Record<string, number>, extra: Record<string, Record<string, number>> = {}) => ({ t, p: {}, s: {}, d: {}, c: {}, f: {}, e: {}, ...extra });

describe("trafic — classement des sources", () => {
  it("utm_source prioritaire, sinon site précédent, sinon accès direct", () => {
    expect(source("instagram", "https://www.google.com/")).toBe("instagram");
    expect(source("IG", null)).toBe("instagram");
    expect(source(null, "https://l.instagram.com/?u=x")).toBe("instagram");
    expect(source(null, "https://www.tiktok.com/")).toBe("tiktok");
    expect(source(null, "https://www.google.fr/")).toBe("google");
    expect(source(null, "https://t.me/goldealsclub")).toBe("telegram");
    expect(source(null, "https://m.youtube.com/")).toBe("youtube");
    expect(source(null, "https://goldealsclub.com/deals")).toBe("accès direct");
    expect(source(null, "")).toBe("accès direct");
    expect(source(null, "https://exemple.org/page")).toBe("exemple.org");
  });
  it("appareil, robots et pages", () => {
    expect(appareil("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0) Mobile")).toBe("mobile");
    expect(appareil("Mozilla/5.0 (Windows NT 10.0; Win64; x64)")).toBe("ordinateur");
    expect(robot("Googlebot/2.1")).toBe(true);
    expect(robot("facebookexternalhit/1.1")).toBe(true);
    expect(robot("Mozilla/5.0 (Windows NT 10.0)")).toBe(false);
    expect(page("/deals/?utm_source=ig#top")).toBe("/deals");
    expect(page("")).toBe("/");
  });
});

describe("trafic — calculs", () => {
  const AUJ = "2026-12-20";
  it("totaux, comparaison et jour de mise en service partiel", () => {
    const { P, jours } = joursNecessaires("j7", AUJ);
    expect(jours.length).toBe(14);
    const donnees: Record<string, ReturnType<typeof jourDe>> = {};
    // Mise en service le 2026-12-05 : la période précédente (07→13) est complète.
    for (const j of jours) donnees[j] = jourDe({ pv: 30, visites: 10, clics: 2, favoris: 1 }, { s: { instagram: 6, tiktok: 4 }, c: { a: 2 }, p: { "/": 30 } });
    const out = calculer(donnees, P, "auto", "2026-12-05", new Map([["a", { titre: "Air Max", marque: "Nike", marchand: "Snipes" }]]));
    expect(out.kpi).toMatchObject({ mesure: "complete", visites: 70, pagesVues: 210, clics: 14, favoris: 7, pagesParVisite: 3, tauxClic: 20 });
    expect(out.precedent?.visites).toBe(70);
    expect(out.serie).toHaveLength(7);
    expect(out.sources[0]).toEqual({ nom: "instagram", n: 42 });
    expect(out.offresCliquees[0]).toMatchObject({ id: "a", clics: 14, titre: "Air Max", marchand: "Snipes" });
    expect(out.marchands[0]).toEqual({ nom: "Snipes", n: 14 });
  });
  it("avant la mise en service : non mesuré (null), pas de comparaison", () => {
    const { P } = joursNecessaires("j7", AUJ);
    const out = calculer({ "2026-12-20": jourDe({ pv: 5, visites: 2 }) }, P, "jour", "2026-12-20");
    expect(out.kpi.mesure).toBe("partielle");
    expect(out.kpi.visites).toBe(2);
    expect(out.precedent).toBeNull();
    expect(out.serie[0].visites).toBeNull();
    expect(out.serie[6].visites).toBe(2);
    const vide = calculer({}, P, "jour", null);
    expect(vide.kpi.mesure).toBe("aucune");
    expect(vide.kpi.visites).toBeNull();
  });
});
