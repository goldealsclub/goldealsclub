import { describe, expect, it } from "vitest";
import { choisirPour, htmlAlerte, profilPropre, resumeProfil, taillesOffre } from "@/lib/alerte-soldes.js";
import { articlesDeLaVideo, dateCourte, videosAMontrer, type VideoDuJour } from "@/lib/videos-du-jour";
import type { Deal } from "@/lib/data";

const offre = (o: Partial<Deal> & { id: string }): Deal => ({
  title: "Produit", brand: "Nike", category: "sneakers", gender: "homme", gender_label: "Homme",
  sale_price: 60, original_price: 100, discount_percent: 40, image_url: "https://img/x.jpg",
  product_url: "https://boutique/p", affiliate_url: null, merchant: "Snipes EU", source: "awin", currency: "EUR",
  description: "", promo_start_date: "", promo_end_date: null, is_super_deal: false, deal_level: "bon-deal", flame_count: 0,
  ...o,
} as Deal);

describe("Alerte soldes", () => {
  it("nettoie le profil envoyé par le formulaire", () => {
    expect(profilPropre({ genre: "x", pointure: "99", taille: "m", marques: "nike,Inconnue,adidas" }))
      .toEqual({ genre: "tous", pointure: "", taille: "M", marques: ["Nike", "adidas"] });
    expect(resumeProfil({ genre: "femme", pointure: "38", marques: ["Vans"] })).toBe("femme · pointure 38 · Vans");
  });

  it("lit pointures et tailles des offres", () => {
    // La fraction est gardée (30/12/2026) : 42⅔ n'est pas 42.
    expect([...taillesOffre({ category: "sneakers", sizes: ["EU 42 2/3", "43.5", "44"] })]).toEqual(["p:42.67", "p:43.5", "p:44"]);
    expect([...taillesOffre({ category: "hoodies", sizes: ["S/M", "2XL"] })]).toEqual(["t:S", "t:M", "t:XXL"]);
  });

  it("garde la pointure, le genre et met les marques choisies en tête", () => {
    const deals = [
      offre({ id: "a", brand: "Puma", sizes: ["42"] }),
      offre({ id: "b", brand: "Vans", sizes: ["42", "43"] }),
      offre({ id: "c", brand: "Nike", sizes: ["40"] }), // pas la bonne pointure
      offre({ id: "d", brand: "Vans", gender: "femme", sizes: ["42"] }), // pas le bon genre
      offre({ id: "e", brand: "Carhartt WIP", category: "hoodies", sizes: ["M", "L"] }),
      offre({ id: "f", brand: "adidas", category: "hoodies", sizes: ["S"] }), // pas la bonne taille
    ];
    const ids = choisirPour({ genre: "homme", pointure: "42", taille: "M", marques: ["Vans"] }, deals).map((d) => d.id);
    expect(ids[0]).toBe("b");
    expect(ids).toEqual(expect.arrayContaining(["a", "b", "e"]));
    expect(ids).not.toContain("c");
    expect(ids).not.toContain("d");
    expect(ids).not.toContain("f");
  });

  it("produit un e-mail avec le lien de désinscription et sans balise injectée", () => {
    const h = htmlAlerte([offre({ id: "x", title: "<script>", sizes: ["42"] })], { pointure: "42" }, { desinscription: "https://site/stop" });
    expect(h).toContain("https://site/stop");
    expect(h).toContain("pointure 42");
    expect(h).not.toContain("<script>");
  });
});

describe("Vu en vidéo", () => {
  const v: VideoDuJour = { theme: "sneakers", label: "Sneakers", date: "2026-12-17", video: "s.mp4", poster: "s.jpg",
    offres: [{ id: "a" }, { id: "absent" }, { id: "b" }] };

  it("retrouve les articles de la vidéo dans l'ordre et compte les absents", () => {
    const cat = [offre({ id: "b" }), offre({ id: "a" }), offre({ id: "z", discount_percent: 50 })];
    const r = articlesDeLaVideo(v, cat, 2);
    expect(r.trouves.map((d) => d.id)).toEqual(["a", "b"]);
    expect(r.absents).toBe(1);
    expect(r.complement).toEqual([]);
  });

  it("complète avec les promos du thème quand il manque des articles", () => {
    const cat = [offre({ id: "a" }), offre({ id: "h", category: "hoodies" }), offre({ id: "s2" })];
    const r = articlesDeLaVideo(v, cat, 4);
    expect(r.complement.map((d) => d.id)).toEqual(["s2"]);
  });

  it("date et ordre des vidéos", () => {
    expect(dateCourte("2026-12-17")).toBe("17 décembre");
    const l = videosAMontrer([{ ...v, theme: "enfants" }, v, { ...v, theme: "bestof" }]);
    expect(l.map((x) => x.theme)).toEqual(["sneakers", "enfants"]);
    expect(videosAMontrer(l, "enfants").map((x) => x.theme)).toEqual(["enfants"]);
  });
});

import { baisses, htmlAlertePrix, sujetAlertePrix } from "@/lib/alerte-prix.js";

describe("Alerte baisse de prix", () => {
  const jour = 86400000;
  const maintenant = Date.UTC(2026, 11, 20);
  it("annonce une baisse d'au moins 5 % et met la référence à jour", () => {
    const cat = new Map([["a", offre({ id: "a", sale_price: 90 })], ["b", offre({ id: "b", sale_price: 97 })]]);
    const r = baisses([
      { id: "a", email: "x@y.fr", p: 100, t: maintenant - jour },
      { id: "b", email: "x@y.fr", p: 100, t: maintenant - jour }, // -3 % : rien
      { id: "c", email: "z@y.fr", p: 50, t: maintenant - jour }, // absente : on attend
      { id: "a", email: "vieux@y.fr", p: 100, t: maintenant - 200 * jour }, // oubliée
    ], cat, maintenant);
    expect([...r.parEmail.keys()]).toEqual(["x@y.fr"]);
    expect(r.parEmail.get("x@y.fr")!.map((i) => i.ancien)).toEqual([100]);
    expect(r.majs).toEqual([{ id: "a", email: "x@y.fr", p: 90, t: maintenant - jour }]);
    expect(r.supprimees.map((a) => a.email)).toEqual(["vieux@y.fr"]);
  });
  it("e-mail et sujet", () => {
    const items = [{ deal: offre({ id: "a", title: "Air Max", sale_price: 90 }), ancien: 100 }];
    expect(sujetAlertePrix(items)).toBe("Baisse de prix : Nike Air Max à 90 €");
    const h = htmlAlertePrix(items, { desinscription: "https://site/stop" });
    expect(h).toContain("au lieu de 100 €");
    expect(h).toContain("https://site/stop");
  });
});
