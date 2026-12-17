import { describe, it, expect } from "vitest";
import { epingle, TABLEAUX } from "../../remotion/scripts/publish-pinterest.mjs";

describe("épingles Pinterest", () => {
  const o = { id: "awin-7322-46520448121", title: "Fila Courtball Low Femme - Blanc", brand: "Fila", merchant: "JD Sports FR", category: "sneakers", salePrice: 35, originalPrice: 60 };
  it("titre, description et lien de l'article", () => {
    const p = epingle(o, "sneakers");
    expect(p.titre).toBe("Fila Courtball Low Femme - Blanc à 35 € (-42 %)");
    expect(p.description).toContain("35 € au lieu de 60 € (-42 %) chez JD Sports.");
    expect(p.description).toContain("#fila");
    expect(p.lien).toBe("https://www.goldealsclub.com/deal/awin-7322-46520448121?cat=sneakers&utm_source=pinterest&utm_medium=social&utm_campaign=epingle");
  });
  it("limites Pinterest : titre 100, description 800", () => {
    const p = epingle({ ...o, title: "x".repeat(300) }, "vetements");
    expect(p.titre.length).toBeLessThanOrEqual(100);
    expect(p.description.length).toBeLessThanOrEqual(800);
  });
  it("un tableau par thème", () => {
    expect(Object.keys(TABLEAUX)).toEqual(["sneakers", "vetements", "accessoires", "enfants"]);
  });
});
