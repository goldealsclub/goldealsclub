import { describe, it, expect } from "vitest";
import { normaliserTaille as n, taillesDe, ordreTaille, libelleTaille, afficherTaille, taillesTriees, correspondance } from "@/lib/sizes";

describe("tailles — normalisation", () => {
  it("pointures (chaussures)", () => {
    for (const s of ["42", "EU 42", "42.0"]) expect(n(s, "sneakers")).toEqual(["p:42"]);
    // La fraction est gardée : 42½ et 42⅔ ne sont pas 42 (30/12/2026).
    for (const s of ["42.5", "42,5", "EU 42 1/2", "42½"]) expect(n(s, "sneakers")).toEqual(["p:42.5"]);
    for (const s of ["42 2/3", "42.666", "EU 42 2/3", "42⅔"]) expect(n(s, "sneakers")).toEqual(["p:42.67"]);
    for (const s of ["47 1/3", "47.333", "47⅓"]) expect(n(s, "sneakers")).toEqual(["p:47.33"]);
    expect(n("28", "sneakers")).toEqual(["p:28"]);
    // Grandes pointures
    expect(n("EU 49 1/3", "sneakers")).toEqual(["p:49.33"]);
    expect(n("51", "sneakers")).toEqual(["p:51"]);
  });
  it("vêtements : lettres, alias et combinaisons", () => {
    expect(n("m", "hoodies")).toEqual(["t:M"]);
    expect(n("2XL", "hoodies")).toEqual(["t:XXL"]);
    expect(n("XXXL", "vestes")).toEqual(["t:3XL"]);
    // 4XL n'est plus confondu avec 3XL
    expect(n("4XL", "vestes")).toEqual(["t:4XL"]);
    expect(n("2XS", "vestes")).toEqual(["t:XXS"]);
    expect(n("S/M", "t-shirts")).toEqual(["t:S", "t:M"]);
    expect(n("38", "pantalons")).toEqual(["t:38"]);
    expect(n("31", "pantalons")).toEqual(["t:31"]);
  });
  it("enfant : âges et tailles en cm", () => {
    expect(n("7 - 8 ANS", "hoodies")).toEqual(["e:7"]);
    expect(n("9 - 10 ANS", "hoodies")).toEqual(["e:9"]);
    expect(n("11-12Y", "pantalons")).toEqual(["e:11"]);
    expect(n("140", "t-shirts")).toEqual(["e:9"]);
    expect(n("110/116", "t-shirts")).toEqual(["e:5"]);
  });
  it("taille unique et valeurs inconnues", () => {
    expect(n("ONE SIZE")).toEqual(["u"]);
    expect(n("Taille unique")).toEqual(["u"]);
    expect(n("W32 L34", "pantalons")).toEqual([]);
    expect(n("")).toEqual([]);
  });
  it("offre, ordre et libellés", () => {
    expect(taillesDe({ category: "sneakers", sizes: ["42", "42.5", "43 1/3"] })).toEqual(["p:42", "p:42.5", "p:43.33"]);
    // Listes envoyées dans un seul champ (Blue Tomato)
    expect(taillesDe({ category: "hoodies", sizes: ["L,M,S"] })).toEqual(["t:L", "t:M", "t:S"]);
    expect(taillesDe({ category: "sneakers", sizes: ["42,5"] })).toEqual(["p:42.5"]);
    expect(taillesDe({ category: "sneakers" })).toEqual([]);
    expect(["t:XL", "t:S", "p:41", "e:7"].sort((a, b) => ordreTaille(a) - ordreTaille(b))).toEqual(["p:41", "t:S", "t:XL", "e:7"]);
    expect(libelleTaille("e:7")).toBe("7-8 ans");
    expect(libelleTaille("u", "en")).toBe("One size");
    expect(libelleTaille("p:47.33")).toBe("47⅓");
    expect(libelleTaille("p:47.5")).toBe("47½");
    expect(libelleTaille("p:47")).toBe("47");
  });
  it("affichage et tri des tailles brutes", () => {
    expect(afficherTaille("42 2/3")).toBe("42⅔");
    expect(afficherTaille("36.666")).toBe("36⅔");
    expect(afficherTaille("40.5")).toBe("40½");
    expect(afficherTaille("2XL")).toBe("XXL");
    expect(afficherTaille("ONE SIZE")).toBe("Taille unique");
    expect(taillesTriees({ category: "sneakers", sizes: ["43", "41.5", "42 2/3", "41"] })).toEqual(["41", "41½", "42⅔", "43"]);
    expect(taillesTriees({ category: "hoodies", sizes: ["XL", "S", "2XL", "M"] })).toEqual(["S", "M", "XL", "XXL"]);
  });
  it("correspondance exacte ou proche", () => {
    const offre = ["p:47.33", "p:48"];
    expect(correspondance(offre, ["p:47"]).exactes).toEqual([]);
    expect(correspondance(offre, ["p:47"], true).proches).toEqual(["p:47.33"]);
    expect(correspondance(offre, ["p:48"]).exactes).toEqual(["p:48"]);
    expect(correspondance(["p:47.5"], ["p:47"], true).proches).toEqual(["p:47.5"]);
    expect(correspondance(["p:48"], ["p:47"], true).proches).toEqual([]);
  });
});
