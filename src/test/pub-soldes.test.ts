import { describe, expect, it } from "vitest";
import { alternatives, etatOffre, lignesPub, pubVisible, remiseAffichee, type ConfigPub } from "@/lib/pub-soldes";
import type { Deal } from "@/lib/data";

const deal = (o: Partial<Deal> & { id: string }): Deal => ({
  title: "Article", brand: "Puma", category: "sneakers", sale_price: 34.99, original_price: 64.99, discount_percent: 46,
  merchant: "DressInn FR", image_url: "", product_url: "", affiliate_url: "", ...o,
} as unknown as Deal);

const config: ConfigPub = {
  campagne: "soldes_hiver_2027", titre: "Vus dans notre pub", debut: "2027-01-06T08:00:00+01:00",
  offres: [
    { id: "a", role: "vedette", image: "/a.webp", marque: "New Balance", nom: "530", boutique: "DressInn", prix: 79.99, ancien: 130 },
    { id: "b", role: "offre", image: "/b.webp", marque: "Puma", nom: "Caven 2.0", boutique: "DressInn", prix: 34.99, ancien: 64.99 },
    { id: "c", role: "offre", image: "/c.webp", marque: "Puma", nom: "Caven 2.0", boutique: "DressInn", prix: 34.99, ancien: 64.99 },
  ],
};

describe("Vus dans notre pub", () => {
  it("garde l'ordre de la vidéo et retrouve chaque offre par son identifiant", () => {
    const l = lignesPub(config, [deal({ id: "c" }), deal({ id: "a", brand: "New Balance", sale_price: 79.99, original_price: 130 }), deal({ id: "b" })]);
    expect(l.map((x) => x.pub.id)).toEqual(["a", "b", "c"]);
    expect(l.every((x) => x.etat === "ok")).toBe(true);
  });

  it("affiche le prix réel : plus bas, plus haut, ou offre indisponible", () => {
    const pub = config.offres[1];
    expect(etatOffre(pub, deal({ id: "b", sale_price: 29.99 }))).toBe("baisse");
    expect(etatOffre(pub, deal({ id: "b", sale_price: 39.99 }))).toBe("hausse");
    expect(etatOffre(pub, null)).toBe("indisponible");
  });

  it("propose des alternatives de la même marque pour une offre épuisée, sans reprendre les offres de la pub", () => {
    const d = [deal({ id: "b" }), deal({ id: "x", discount_percent: 30 }), deal({ id: "y", discount_percent: 55 }), deal({ id: "z", brand: "Nike", discount_percent: 60 })];
    const alt = alternatives(config.offres[2], null, d, new Set(["a", "b", "c"]));
    expect(alt.map((x) => x.id)).toEqual(["y", "x"]);
  });

  it("calcule la remise sur les prix affichés", () => {
    expect(remiseAffichee(79.99, 130)).toBe(38);
    expect(remiseAffichee(50, 40)).toBeNull();
  });

  it("n'apparaît qu'au lancement des soldes (6 janvier, 8 h à Paris), sauf en aperçu", () => {
    expect(pubVisible(config, new Date("2027-01-06T06:59:00Z"))).toBe(false);
    expect(pubVisible(config, new Date("2027-01-06T07:00:00Z"))).toBe(true);
    expect(pubVisible(config, new Date("2026-12-30T10:00:00Z"), true)).toBe(true);
  });
  it("retrouve une offre dont le flux change la fin de l'identifiant chaque nuit (clé produit)", () => {
    const c: ConfigPub = { ...config, offres: [{ ...config.offres[1], id: "awin-D17002-404486_09_111", cle: "awin-D17002-404486_09_" }] };
    const l = lignesPub(c, [deal({ id: "awin-D17002-404486_09_222", sale_price: 34.99 }), deal({ id: "awin-D17002-999_01_333" })]);
    expect(l[0].deal?.id).toBe("awin-D17002-404486_09_222");
    expect(l[0].etat).toBe("ok");
  });
});
