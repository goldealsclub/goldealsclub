import { describe, it, expect } from "vitest";
import { analyser, rechercher, normaliser, suggestions } from "@/lib/recherche";
import type { Deal } from "@/lib/data";

const offre = (id: string, brand: string, title: string, o: Partial<Deal> = {}): Deal => ({
  id, brand, title, category: "sneakers", gender: "homme", gender_label: "Homme", sale_price: 50, original_price: 100, discount_percent: 50,
  image_url: "x", product_url: `https://boutique.fr/${id}`, affiliate_url: null, merchant: "Snipes EU", source: "awin", currency: "EUR",
  description: "", promo_start_date: "", promo_end_date: null, is_super_deal: false, deal_level: "bon-deal", flame_count: 2, popularity: 0,
  saved: false, detected_at: "", ...o,
} as Deal);

const catalogue: Deal[] = [
  offre("1", "New Balance", "New Balance 530 Sneakers blanc"),
  offre("2", "New Balance", "New Balance 5300 Sneakers"),
  offre("3", "New Balance", "530 Enfant", { gender: "enfant" }),
  offre("4", "adidas", "Gazelle Bold rose", { gender: "femme" }),
  offre("5", "adidas", "Gazelle Indoor"),
  offre("6", "adidas", "Chaussures de Basket-ball adidas Harden Volume 8"),
  offre("7", "Nike", "Air Force 1 '07", { sizes: ["47.5", "48"] }),
  offre("8", "Nike", "Air Max 90", { sizes: ["EU 47 1/3"] }),
  offre("9", "Hardy", "Veste Hardware", { category: "vestes" }),
  offre("10", "Puma", "Suede Classic", { merchant: "JD Sports FR" }),
];

describe("recherche", () => {
  it("normalise accents, casse et virgule décimale", () => {
    expect(normaliser("Écharpe NIKE 47,5")).toBe("echarpe nike 47.5");
  });
  it("les nombres sont entiers : 530 ne trouve pas 5300", () => {
    const r = rechercher(catalogue, "New Balance 530");
    expect(r.exacts.map((d) => d.id).sort()).toEqual(["1", "3"]);
    // modèles adultes avant les modèles enfant
    expect(r.exacts[0].id).toBe("1");
  });
  it("abréviations : NB, AF1", () => {
    expect(rechercher(catalogue, "nb 530").exacts.length).toBe(2);
    expect(rechercher(catalogue, "af1").exacts.map((d) => d.id)).toEqual(["7"]);
  });
  it("plus de correspondance par lettres éparses : Harden ne trouve que Harden", () => {
    expect(rechercher(catalogue, "Harden").exacts.map((d) => d.id)).toEqual(["6"]);
  });
  it("faute de frappe corrigée et signalée", () => {
    const r = rechercher(catalogue, "adidas gazele");
    expect(r.corrections).toEqual({ gazele: "gazelle" });
    expect(r.exacts.length).toBe(2);
  });
  it("couleur : exacts d'abord, autres coloris à part", () => {
    const r = rechercher(catalogue, "Adidas Gazelle rose");
    expect(r.exacts.map((d) => d.id)).toEqual(["4"]);
    expect(r.similaires.map((d) => d.id)).toEqual(["5"]);
    expect(r.raisonSimilaires).toBe("couleur");
  });
  it("genre : « homme » exclut les modèles femme, proposés à part", () => {
    const r = rechercher(catalogue, "gazelle homme");
    expect(r.exacts.map((d) => d.id)).toEqual(["5"]);
    expect(r.raisonSimilaires).toBe("genre");
  });
  it("taille dans la requête : exacte, puis pointures proches", () => {
    const a = analyser("Nike taille 47,5");
    expect(a.tailles).toEqual(["p:47.5"]);
    expect(a.sansTailles).toBe("nike");
    const r = rechercher(catalogue, "Nike taille 47,5");
    expect(r.exacts.map((d) => d.id)).toEqual(["7"]);
    expect(r.similaires.map((d) => d.id)).toEqual(["8"]);
  });
  it("boutique : « jd » et suggestions marques / boutiques", () => {
    expect(rechercher(catalogue, "jd sports").exacts.map((d) => d.id)).toEqual(["10"]);
    const s = suggestions(catalogue, "sni");
    expect(s.boutiques[0]).toEqual({ nom: "Snipes", n: 9 });
  });
  it("aucun résultat : rien d'inventé", () => {
    const r = rechercher(catalogue, "xyzqwe");
    expect(r.exacts).toEqual([]);
    expect(r.similaires).toEqual([]);
  });
});
