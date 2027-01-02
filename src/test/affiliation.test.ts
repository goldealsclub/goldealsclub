import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { analyserLien, lienSortant, lienPubliable, reseauDuLien, RESEAUX, poserParams } from "@/lib/affiliation.js";
import { compactDeals, expandDeals } from "@/lib/catalogue-compact.js";
import { construireRapport, exclusionAcceptable, incidents, verifierServies } from "@/lib/sante-affiliations.js";
import { adressePublique } from "@/components/ShareMenu";

// Formats réels relevés dans le catalogue du 01/01/2027 (un par réseau et par forme de lien).
const AWIN = { id: "awin-122628-45694337912", source: "awin", merchant: "Snipes EU", affiliate_url: "https://www.awin1.com/pclick.php?p=45694337912&a=2806680&m=122628" };
const AWIN_CREAD = { id: "awin-123918-46480230777173", source: "awin", merchant: "PlanetFoot", affiliate_url: "https://www.awin1.com/cread.php?awinmid=123918&awinaffid=2806680&ued=https%3A%2F%2Fplanetfoot.com%2Fproducts%2Fshort%3Fvariant%3D46480230777173" };
const DAISYCON = { id: "awin-D20602-148753985", source: "daisycon", merchant: "DressInn FR", affiliate_url: "https://partners.tradeinn.com/c/?si=20602&li=1961534&wi=460459&pid=6c7959978b5510c70315d0cff5c90683&dl=dressinn%2Ffr%2Fnapapijri%2F142271055%2Fp%3Fid_producte%3D148753985%26country%3DFR&ws=" };
const DAISYCON_RAKUTEN = { id: "awin-D15138-190665662788", source: "daisycon", merchant: "Dr. Martens FR", affiliate_url: "https://fr135.net/c/?si=15138&li=1661177&wi=460459&pid=e01d4c5ec248f5e43f7f8251f84f2319&dl=link%3Fid%3Dp5Zs8TJlngw%26offerid%3D2174914.4152%26type%3D15%26murl%3Dhttps%253A%252F%252Fwww.drmartens.com%252Ffr%252Fp%252F31976253" };
const KWANKO = { id: "awin-K77073-4292686", source: "kwanko", merchant: "Sarenza FR", affiliate_url: "https://action.metaffiliation.com/trk.php?mclic=P512D1158F0C917S1UE41328d05308022V4" };
const KWANKO_DOMAINE = { id: "awin-K53401-P1500M-36CHA-L", source: "kwanko", merchant: "Deeluxe FR", affiliate_url: "https://nou.deeluxe.fr/?P4D09958F0C91DS1UD4129c70270986V4" };

describe("Réseau d'une offre : lu dans le lien, jamais dans le préfixe « awin- »", () => {
  it("reconnaît Awin, Daisycon (domaines variés, y compris ceux des annonceurs) et Kwanko (domaines propres)", () => {
    expect(reseauDuLien(AWIN.affiliate_url)).toBe("awin");
    expect(reseauDuLien(AWIN_CREAD.affiliate_url)).toBe("awin");
    expect(reseauDuLien(DAISYCON.affiliate_url)).toBe("daisycon");
    expect(reseauDuLien(DAISYCON_RAKUTEN.affiliate_url)).toBe("daisycon");
    expect(reseauDuLien(KWANKO.affiliate_url)).toBe("kwanko");
    expect(reseauDuLien(KWANKO_DOMAINE.affiliate_url)).toBe("kwanko");
    expect(reseauDuLien("https://www.jdsports.fr/product/x/1/")).toBe("");
  });
  it("valide les liens Goldeals Club de chaque réseau", () => {
    for (const o of [AWIN, AWIN_CREAD, DAISYCON, DAISYCON_RAKUTEN, KWANKO, KWANKO_DOMAINE]) {
      expect(analyserLien(o), o.merchant).toMatchObject({ statut: "valide" });
    }
  });
});

describe("Protection des commissions", () => {
  it("refuse un lien marchand non affilié, absent, d'un autre éditeur ou d'une autre boutique", () => {
    expect(analyserLien({ ...AWIN, affiliate_url: "https://www.snipes.com/fr-fr/p/x" }).statut).toBe("non_affilie");
    expect(analyserLien({ ...AWIN, affiliate_url: "" }).statut).toBe("manquant");
    expect(analyserLien({ ...AWIN, affiliate_url: AWIN.affiliate_url.replace("a=2806680", "a=111111") })).toMatchObject({ statut: "invalide", critique: true });
    expect(analyserLien({ ...AWIN, affiliate_url: AWIN.affiliate_url.replace("m=122628", "m=7322") }).statut).toBe("invalide");
    expect(analyserLien({ ...DAISYCON, affiliate_url: DAISYCON.affiliate_url.replace("wi=460459", "wi=1") })).toMatchObject({ statut: "invalide", critique: true });
    expect(analyserLien({ ...DAISYCON, affiliate_url: DAISYCON.affiliate_url.replace("si=20602", "si=20607") }).statut).toBe("invalide");
    expect(analyserLien({ ...KWANKO, affiliate_url: KWANKO.affiliate_url.replace("F0C917", "F0C999") })).toMatchObject({ statut: "invalide", critique: true });
  });
  it("ne prend jamais un lien Daisycon ou Kwanko pour un lien Awin (et inversement)", () => {
    expect(analyserLien({ ...DAISYCON, affiliate_url: AWIN.affiliate_url }).statut).toBe("invalide");
    expect(analyserLien({ ...AWIN, source: "awin", affiliate_url: KWANKO.affiliate_url }).statut).toBe("invalide");
  });
  it("refuse la double affiliation", () => {
    const double = `https://www.awin1.com/cread.php?awinmid=123918&awinaffid=2806680&ued=${encodeURIComponent("https://fr135.net/c/?si=1&li=2&wi=460459")}`;
    expect(analyserLien({ ...AWIN_CREAD, affiliate_url: double }).statut).toBe("invalide");
  });
  it("sans lien vérifié : aucun lien sortant (pas de repli sur l'adresse marchande)", () => {
    expect(lienSortant({ ...AWIN, affiliate_url: "", product_url: "https://www.snipes.com/p/1" })).toBeNull();
    expect(lienPubliable({ ...AWIN, affiliate_url: "https://www.snipes.com/p/1" })).toBe(false);
  });
});

describe("Sous-identifiants officiels, sans réécrire le lien", () => {
  it("Awin : clickref, clickref2, clickref3", () => {
    const u = new URL(lienSortant(AWIN, { ref: "awin-122628-1__abc_1", source: "pub_meta", emplacement: "carte" })!);
    expect(u.searchParams.get("clickref")).toBe("awin-122628-1__abc_1");
    expect(u.searchParams.get("clickref2")).toBe("pub_meta");
    expect(u.searchParams.get("clickref3")).toBe("carte");
    expect(u.searchParams.get("a")).toBe("2806680");
  });
  it("Daisycon : ws, paramètre dl intact octet pour octet", () => {
    const l = lienSortant(DAISYCON, { source: "instagram", emplacement: "vitrine-soldes" })!;
    expect(l).toBe(DAISYCON.affiliate_url.replace("&ws=", "&ws=instagram-vitrine-soldes"));
    const l2 = lienSortant(DAISYCON_RAKUTEN, { emplacement: "carte" })!;
    expect(l2.startsWith(DAISYCON_RAKUTEN.affiliate_url)).toBe(true);
  });
  it("Kwanko : jeton signé jamais modifié", () => {
    expect(lienSortant(KWANKO, { source: "pub_meta", emplacement: "carte" })).toBe(KWANKO.affiliate_url);
  });
  it("sans accord de mesure (contexte vide) : lien affilié inchangé", () => {
    for (const o of [AWIN, DAISYCON, KWANKO]) expect(lienSortant(o, {})).toBe(o.affiliate_url);
  });
  it("valeurs nettoyées (aucun caractère hors liste)", () => {
    expect(poserParams("https://x/?a=1", { clickref: "abc" })).toBe("https://x/?a=1&clickref=abc");
    const u = lienSortant(AWIN, { source: "<script>", emplacement: "carte" })!;
    expect(u).not.toContain("<");
  });
});

describe("Architecture évolutive : un nouveau réseau se branche par configuration", () => {
  it("un réseau ajouté au registre est reconnu, vérifié et reçoit ses sous-identifiants partout", () => {
    const avant = { ...RESEAUX };
    (RESEAUX as Record<string, unknown>).testnet = {
      nom: "TestNet", etat: "actif", editeur: "GDC42",
      detecter: (u: URL) => u.hostname === "track.testnet.example",
      verifier(u: URL) { return u.searchParams.get("pub") === "GDC42" ? { statut: "valide", raison: "" } : { statut: "invalide", raison: "éditeur", critique: true }; },
      sousId: (url: string, c: { emplacement?: string }) => poserParams(url, { sub: c.emplacement || "" }),
    };
    try {
      const o = { id: "tn-1", source: "testnet", merchant: "Boutique Test", affiliate_url: "https://track.testnet.example/go?pub=GDC42&p=1" };
      expect(analyserLien(o)).toMatchObject({ statut: "valide", reseau: "testnet" });
      expect(lienSortant(o, { emplacement: "carte" })).toBe(`${o.affiliate_url}&sub=carte`);
      const r = construireRapport({ catalogue: [o, { ...o, id: "tn-2", affiliate_url: "https://track.testnet.example/go?pub=AUTRE" }] });
      expect(r.lignes.find((l: { reseau: string }) => l.reseau === "testnet")).toMatchObject({ importees: 2, valides: 1, invalides: 1 });
    } finally {
      delete (RESEAUX as Record<string, unknown>).testnet;
      expect(Object.keys(RESEAUX)).toEqual(Object.keys(avant));
    }
  });
  it("un réseau reconnu sans partenariat configuré n'est jamais proposé", () => {
    const o = { id: "x", source: "", merchant: "M", affiliate_url: "https://clk.tradedoubler.com/click?p=1&a=2&g=3" };
    expect(analyserLien(o).statut).toBe("a_verifier");
    expect(lienPubliable(o)).toBe(false);
  });
});

describe("Santé des affiliations", () => {
  const base = { title: "T", brand: "Nike", sale_price: 50, original_price: 100, image_url: "https://x/a.jpg" };
  it("catalogue du jour : 100 % des offres servies ont un lien valide, même après compaction", () => {
    const d = JSON.parse(fs.readFileSync("public/deals.json", "utf8"));
    const p = JSON.parse(fs.readFileSync("public/premium.json", "utf8"));
    const servi = verifierServies(expandDeals(compactDeals(d)), p);
    expect(servi.anomalies).toEqual([]);
    expect(servi.couverture).toBe(100);
  }, 60000);
  it("niveaux : vert, orange (offres écartées), rouge (éditeur incorrect, offre de la pub)", () => {
    const ok = { ...base, ...AWIN };
    expect(construireRapport({ catalogue: [ok] }).niveau).toBe("vert");
    const manquant = { ...base, ...DAISYCON, id: "awin-D20602-2", affiliate_url: "" };
    const r1 = construireRapport({ catalogue: [ok, manquant] });
    expect(r1.niveau).toBe("orange");
    expect(r1.resume.couvertureAvantExclusion).toBe(50);
    const autre = { ...base, ...AWIN, id: "awin-122628-9", affiliate_url: "https://www.awin1.com/pclick.php?p=9&a=1&m=122628" };
    expect(construireRapport({ catalogue: [ok, autre] }).niveau).toBe("rouge");
    expect(construireRapport({ catalogue: [ok, manquant], idsPub: [manquant.id] }).niveau).toBe("rouge");
  });
  it("jamais 100 % sans données ; publication bloquée au-delà du seuil d'exclusion", () => {
    const vide = construireRapport({ catalogue: [] });
    expect(vide.resume.couverture).toBeNull();
    expect(exclusionAcceptable(vide).ok).toBe(false);
    const cat = Array.from({ length: 100 }, (_, i) => ({ ...base, ...AWIN, id: `awin-122628-${i}`, affiliate_url: i < 20 ? "" : `https://www.awin1.com/pclick.php?p=${i}&a=2806680&m=122628`, source: i < 20 ? "daisycon" : "awin" }));
    expect(exclusionAcceptable(construireRapport({ catalogue: cat })).ok).toBe(false);
  });
  it("boutique disparue ou en forte baisse : signalée ; incidents regroupés et stables", () => {
    const ok = Array.from({ length: 50 }, (_, i) => ({ ...base, ...AWIN, id: `awin-122628-${i}`, affiliate_url: `https://www.awin1.com/pclick.php?p=${i}&a=2806680&m=122628` }));
    const veille = construireRapport({ catalogue: [...ok, { ...base, ...KWANKO }] });
    const jour = construireRapport({ catalogue: ok.slice(0, 10), precedent: veille });
    expect(jour.variations.map((v: { marchand: string; type: string }) => `${v.marchand}:${v.type}`).sort()).toEqual(["Sarenza FR:disparue", "Snipes EU:baisse"]);
    const inc = incidents(jour, { maintenant: Date.parse(jour.date) + 3600e3 });
    expect([...inc.keys()].sort()).toEqual(["variation|awin|Snipes EU", "variation|kwanko|Sarenza FR"]);
    expect(incidents(jour, { maintenant: Date.parse(jour.date) + 40 * 3600e3 }).has("controle-en-retard")).toBe(true);
  });
});

describe("Partage : adresse publique complète", () => {
  it("un chemin relatif devient l'adresse complète du site", () => {
    expect(adressePublique("/deal/awin-122628-44691308662")).toBe("https://www.goldealsclub.com/deal/awin-122628-44691308662");
    expect(adressePublique("https://www.goldealsclub.com/soldes")).toBe("https://www.goldealsclub.com/soldes");
  });
});

import { estDoubleClic } from "@/lib/ouvrir-offre";
describe("double clic vers la boutique (02/01/2027)", () => {
  it("un seul clic compté par offre en 1,5 s", () => {
    expect(estDoubleClic("a", 1000)).toBe(false);
    expect(estDoubleClic("a", 1800)).toBe(true);
    expect(estDoubleClic("b", 1900)).toBe(false);
    expect(estDoubleClic("a", 5000)).toBe(false);
  });
});
