import { describe, it, expect } from "vitest";
import { construireRapport, evolution, aRetenir } from "../../api/_lib/rapport-core.js";
import { semainePrecedente } from "../../api/rapport-hebdo.js";

const donnees = {
  semaine: { debut: "2026-12-14", fin: "2026-12-20" },
  trafic: {
    disponible: true,
    kpi: { visites: 120, pagesVues: 300, clics: 18, tauxClic: 15 },
    precedent: { visites: 100, pagesVues: 250, clics: 9, tauxClic: 9 },
    sources: [{ nom: "instagram", n: 50 }, { nom: "direct", n: 40 }],
    liensReseaux: [{ nom: "tiktok", n: 7 }],
    offresCliquees: [{ id: "a1", clics: 5, titre: "Nike Air Max 90", marchand: "Snipes EU" }],
    marchands: [{ nom: "Snipes EU", n: 9 }],
  },
  awin: { disponible: true, courant: { clics: 30, ventes: 0, ca: 0, commissions: 0 }, precedent: { clics: 20, ventes: 0, ca: 0, commissions: 0 }, partenaires: [] },
  reseaux: {
    disponible: true,
    parReseau: [
      { reseau: "tiktok", publications: 28, vues: 5200, precedent: { vues: 4000 }, interactions: 40, abonnes: 310, variationAbonnes: 12 },
      { reseau: "youtube", publications: 28, vues: 30, precedent: { vues: 40 }, interactions: 0, abonnes: 3, variationAbonnes: 0 },
    ],
    top: [{ reseau: "tiktok", titre: "Sélection sneakers <script>", vues: 3000, lien: "https://www.tiktok.com/@goldealsclub/video/1" }],
  },
  audience: { alerteSoldes: 4, newsletter: 10, alertesPrix: 2 },
  catalogue: { offres: 13547, partenaires: 18, marques: 304, remise_moyenne: 36 },
};

describe("rapport hebdomadaire", () => {
  it("évolution d'une semaine sur l'autre", () => {
    expect(evolution(120, 100)).toBe("+20 %");
    expect(evolution(50, 100)).toBe("−50 %");
    expect(evolution(5, 0)).toBe("nouveau");
    expect(evolution(10, null)).toBe("");
  });

  it("points à retenir tirés des chiffres", () => {
    const p = aRetenir(donnees);
    expect(p[0]).toContain("120 visites");
    expect(p[0]).toContain("+20 %");
    expect(p.some((l) => l.includes("Aucune vente Awin"))).toBe(true);
    expect(p.some((l) => l.includes("TikTok") && l.includes("5"))).toBe(true);
    expect(p.some((l) => l.includes("4 inscrits"))).toBe(true);
  });

  it("e-mail complet, échappé, même quand une source manque", () => {
    const { sujet, html } = construireRapport(donnees);
    expect(sujet).toBe("Goldeals Club : le point de la semaine du 14/12 au 20/12");
    expect(html).toContain("Nike Air Max 90 (Snipes EU)");
    expect(html).not.toContain("<script>");
    const sansAwin = construireRapport({ ...donnees, awin: { disponible: false, raison: "jeton absent" }, reseaux: { disponible: false, raison: "HTTP 500" } });
    expect(sansAwin.html).toContain("Ventes Awin indisponibles (jeton absent)");
    expect(sansAwin.html).toContain("Statistiques des réseaux indisponibles (HTTP 500)");
  });

  it("semaine précédente complète, du lundi au dimanche (heure de Paris)", () => {
    // Lundi 21/12/2026 à 7 h 40 (Paris) → semaine du 14 au 20/12.
    expect(semainePrecedente(Date.parse("2026-12-21T06:40:00Z"))).toMatchObject({ debut: "2026-12-14", fin: "2026-12-20" });
    // Mercredi 23/12 → toujours la dernière semaine complète.
    expect(semainePrecedente(Date.parse("2026-12-23T10:00:00Z"))).toMatchObject({ debut: "2026-12-14", fin: "2026-12-20" });
  });
});
