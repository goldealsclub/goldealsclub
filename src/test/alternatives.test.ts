import { describe, it, expect } from "vitest";
import { alternatives } from "@/lib/alternatives";

const o = (id: string, title: string, brand: string, merchant: string, category = "sneakers", discount_percent = 30) => ({ id, title, brand, merchant, category, discount_percent });

describe("alternatives à une offre terminée", () => {
  const cat = [
    o("a2", "New Balance 2010 Grey", "New Balance", "Snipes"),
    o("b1", "New Balance 2010 Grey", "New Balance", "Courir"),
    o("c1", "New Balance 2010 Black", "New Balance", "Snipes"),
    o("d1", "New Balance 574", "New Balance", "Snipes"),
    o("e1", "Nike Air Max 90", "Nike", "Snipes", "sneakers", 40),
    o("f1", "Nike Hoodie", "Nike", "Snipes", "hoodies", 50),
  ];
  const ref = o("a1", "New Balance 2010 Grey", "New Balance", "Snipes");
  it("respecte l'ordre : taille, boutique, coloris, marque, rayon", () => {
    const g = alternatives(ref, cat);
    expect(g.map((x) => x.cle)).toEqual(["taille", "boutique", "couleur", "marque", "categorie"]);
    expect(g[0].offres.map((x) => x.id)).toEqual(["a2"]);
    expect(g[1].offres.map((x) => x.id)).toEqual(["b1"]);
    expect(g[2].offres.map((x) => x.id)).toEqual(["c1"]);
    expect(g[3].offres.map((x) => x.id)).toEqual(["d1"]);
    expect(g[4].offres.map((x) => x.id)).toEqual(["e1"]);
  });
  it("ne propose jamais l'offre elle-même ni un doublon", () => {
    const ids = alternatives(ref, [...cat, ref]).flatMap((g) => g.offres.map((x) => x.id));
    expect(ids).not.toContain("a1");
    expect(new Set(ids).size).toBe(ids.length);
  });
});
