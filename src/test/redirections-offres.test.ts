import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";

/**
 * Non-régression (31/12/2026) : tous les accès aux offres actuelles mènent au catalogue complet
 * (/category/all) ; /trends seulement pour la rubrique « Tendances » choisie explicitement.
 * Et les deux boutons de la devanture gardent leur place au-dessus du bandeau cookies sur les écrans bas.
 */
const fichiers = (dir: string): string[] => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
  const p = path.join(dir, e.name);
  return e.isDirectory() ? (e.name === "test" ? [] : fichiers(p)) : /\.(tsx|ts)$/.test(e.name) ? [p] : [];
});

describe("liens vers les offres actuelles", () => {
  const sources = fichiers("src").map((f) => [f, fs.readFileSync(f, "utf8")] as const);
  it("« /trends » n'apparaît que pour la rubrique Tendances (menu, pied de page, page Tendances)", () => {
    const autorises = ["src/App.tsx", "src/components/Footer.tsx", "src/components/Header.tsx", "src/pages/TrendsPage.tsx"];
    const usages = sources.filter(([, s]) => /["'`]\/trends["'`]/.test(s)).map(([f]) => f.replace(/\\/g, "/"));
    for (const f of usages) expect(autorises).toContain(f);
    for (const [f, s] of sources) {
      const lignes = s.split("\n").filter((l) => /["'`]\/trends["'`]/.test(l));
      // route de la page, entrée « Tendances » du menu et du pied de page, adresse canonique de la page
      for (const l of lignes) expect(`${f}: ${l.trim()}`).toMatch(/t\.trends|TrendsPage|canonical|path=/);
    }
  });
  it("« Voir les promotions actuelles », « Voir les offres du moment », « Toutes les offres » et l'après-inscription mènent à /category/all", () => {
    const tout = sources.map(([, s]) => s).join("\n");
    for (const motif of [/to="\/category\/all"[\s\S]{0,160}?>\{t\.voirPromos\}/, /to: "\/category\/all", label: t\.allOffers/, /to="\/category\/all" onClick=\{\(\) => suivreOffresMoment\("barre_annonce"\)\}/, /to="\/category\/all" onClick=\{\(\) => suivreOffresMoment\("confirmation_alerte"\)\}/]) {
      expect(tout).toMatch(motif);
    }
    expect(fs.readFileSync("src/components/soldes/Devanture.tsx", "utf8")).toMatch(/to="\/category\/all"\s+onClick=\{\(\) => suivreOffresMoment/);
  });
});

describe("devanture sur les écrans bas (bandeau cookies affiché)", () => {
  const css = fs.readFileSync("src/components/soldes/devanture.css", "utf8");
  it("resserrage jusqu'à 800 px de haut, puis compte à rebours réduit sous 620 px", () => {
    expect(css).toMatch(/@media \(max-width: 899px\) and \(max-height: 800px\)/);
    expect(css).toMatch(/@media \(max-width: 899px\) and \(max-height: 620px\) \{[\s\S]*?\.sd-volet \{ width: 24px/);
  });
  it("boutons jamais réduits sous 48 px de haut", () => {
    const hauteurs = [...css.matchAll(/\.sd-dev-boutons > \.sd-dev-cta \{[^}]*min-height: (\d+)px/g)].map((m) => Number(m[1]));
    expect(Math.min(...hauteurs)).toBeGreaterThanOrEqual(48);
  });
});
