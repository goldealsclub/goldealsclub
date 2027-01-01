import { describe, it, expect } from "vitest";
import { normalizeDeals, isNonFashion } from "@/lib/data";
import type { Deal } from "@/lib/data";

const IMG = "https://images2.productserve.com/?url=ssl%3Acdn.example.com%2Fa.jpg";
const offre = (id: string, title: string, extra: Record<string, unknown> = {}) => ({
  id, title, brand: "Nike", category: "sneakers", gender: "homme", merchant: "JD Sports FR",
  sale_price: 50, original_price: 100, image_url: `${IMG}&id=${id}`, source: "awin",
  affiliate_url: "https://www.awin1.com/pclick.php?p=1&a=2806680&m=7322", ...extra,
});

describe("Coloris et équipement (11/12/2026)", () => {
  it("garde les articles de coloris « Crème » et les vêtements « 3 bandes »", () => {
    expect(isNonFashion("Reebok Classic Leather Femme - Crème, Crème", "sneakers")).toBe(false);
    expect(isNonFashion("Nike Packable Jacket - Crème, Crème", "vestes")).toBe(false);
    expect(isNonFashion("Short de bain 3 bandes", "pantalons")).toBe(false);
    expect(isNonFashion("Veste imperméable avec bandes réfléchissantes Result Prism PU", "vestes")).toBe(false);
  });
  it("écarte toujours les produits d'équipement", () => {
    expect(isNonFashion("Crème chauffante Madform", "autres")).toBe(true);
    expect(isNonFashion("Zeus Bandes de boxe rouge", "autres")).toBe(true);
    expect(isNonFashion("Bande de résistance en tissu Deep Breath (x3)", "autres")).toBe(true);
    expect(isNonFashion("Zeus Ballon de basket", "sneakers")).toBe(true);
  });
});

describe("Offres hors liste : leur page s'ouvre quand même", () => {
  it("range à part doublons, équipement et articles sans prix barré", () => {
    const raw = [
      offre("a", "Nike Dunk Low"),
      { ...offre("b", "Nike Dunk Low taille 42"), image_url: `${IMG}&id=a` }, // même image : doublon
      offre("c", "Zeus Ballon de basket"),
      offre("d", "Nike Air Max 90", { original_price: null }),
      // lien marchand sans affiliation : jamais proposé (02/01/2027)
      offre("e", "Nike Air Force 1", { affiliate_url: "https://www.jdsports.fr/product/af1/1/" }),
    ];
    const horsListe = new Map<string, Deal>();
    const liste = normalizeDeals(raw, horsListe);
    expect(liste.map((d) => d.id)).toEqual(["a"]);
    expect([...horsListe.keys()].sort()).toEqual(["b", "c", "d", "e"]);
    expect(horsListe.get("b")?.discount_percent).toBe(50);
  });
  it("sans carte demandée, la liste est inchangée", () => {
    expect(normalizeDeals([offre("a", "Nike Dunk Low"), offre("c", "Zeus Ballon de basket")]).map((d) => d.id)).toEqual(["a"]);
  });
});
