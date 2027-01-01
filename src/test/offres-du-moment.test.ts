import { describe, it, expect } from "vitest";
import { compter, nombreFr } from "@/lib/compteur-catalogue";
import { trouverOffrePub } from "@/lib/pub-correspondance.js";
import type { Deal } from "@/lib/data";

/** Compteurs réels du catalogue et correspondance des offres de la pub (31/12/2026). */
const deal = (i: number, merchant: string): Deal => ({ id: `d${i}`, merchant, title: "x", brand: "b", sale_price: 10, original_price: 20 } as unknown as Deal);

describe("compteur d'offres et de boutiques", () => {
  it("compte les offres du catalogue chargé et les boutiques sans doublon de pays", () => {
    const deals = [...Array.from({ length: 120 }, (_, i) => deal(i, i % 2 ? "Snipes EU" : "Snipes")), deal(500, "Puma FR"), deal(501, "JD Sports")];
    expect(compter(deals)).toEqual({ offres: 122, boutiques: 3 });
  });
  it("catalogue absent ou manifestement incomplet : rien à afficher (jamais « 0 offre »)", () => {
    expect(compter([])).toBeNull();
    expect(compter([deal(1, "Snipes")])).toBeNull();
  });
  it("format français", () => {
    expect(nombreFr(16462).replace(/\s/g, " ")).toBe("16 462");
  });
});

describe("offre de la pub retrouvée dans le catalogue", () => {
  const pub = { id: "awin-D14965-1040607500838D8B003", marque: "Superdry", nom: "Veste Polaire Borg Vintage", prix: 69.99 };
  const k = { id: "awin-D14965-1040607500838D8B002", brand: "Superdry", title: "Superdry Homme Veste Polaire Borg Vintage Retro Khaki", sale_price: 69.99 };
  const autreCouleur = { id: "awin-D14965-10406075008381LG004", brand: "Superdry", title: "Superdry Homme Veste Polaire Borg Vintage Retro Crème/bleu", sale_price: 69.99 };
  it("même article et même couleur dans une autre taille (référence de taille changée dans le flux)", () => {
    expect(trouverOffrePub(pub, [autreCouleur, k])?.id).toBe(k.id);
  });
  it("jamais un autre coloris, ni un autre article", () => {
    expect(trouverOffrePub(pub, [autreCouleur])).toBeNull();
    expect(trouverOffrePub(pub, [{ ...k, title: "Superdry Sweat à capuche" }])).toBeNull();
  });
  it("identifiants Awin classiques : correspondance exacte seulement", () => {
    expect(trouverOffrePub({ id: "awin-122628-1234567", marque: "New Balance", nom: "2010", prix: 70 }, [{ id: "awin-122628-1234568", brand: "New Balance", title: "2010", sale_price: 70 }])).toBeNull();
  });
});

describe("mesure : événement offres_moment_cta accepté par le serveur", () => {
  it("compté au total, par source de la pub et par emplacement", async () => {
    const { vi } = await import("vitest");
    if (!("timeout" in AbortSignal)) (AbortSignal as unknown as { timeout: () => AbortSignal }).timeout = () => new AbortController().signal;
    vi.stubEnv("KV_REST_API_URL", "https://redis.test");
    vi.stubEnv("KV_REST_API_TOKEN", "t");
    const cmds: string[][] = [];
    vi.stubGlobal("fetch", vi.fn(async (_u: string, init: RequestInit) => { const c = JSON.parse(String(init.body)); cmds.push(...c); return new Response(JSON.stringify(c.map(() => ({ result: 1 }))), { status: 200 }); }));
    vi.resetModules();
    const { default: evt } = await import("../../api/evt.js");
    let statut = 0;
    const res = { status(s: number) { statut = s; return this; }, json() { return this; }, end() { return this; }, setHeader() {} };
    await evt({ method: "POST", headers: { "user-agent": "Mozilla/5.0 (iPhone) Safari" }, body: { type: "offres_moment_cta", metadata: { emplacement: "devanture_accueil", src: "pub_instagram", campagne: "soldes_hiver_2027", appareil: "mobile", phase: "avant" } } }, res);
    const champs = cmds.filter((c) => c[0] === "HINCRBY").map((c) => c[2]);
    expect(champs).toEqual(expect.arrayContaining(["offres_moment_cta", "offres_moment_cta:pub_instagram", "offres_moment_cta@devanture_accueil"]));
    expect(statut).toBeLessThan(300);
    vi.unstubAllEnvs(); vi.unstubAllGlobals();
  });
});

describe("offre de la pub Puma : l'EAN change avec la taille représentée (02/01/2027)", () => {
  it("retrouve Caven III coloris 09 malgré un autre EAN", () => {
    const pub = { id: "awin-D17002-404486_09_4070032660578", marque: "Puma", nom: "Caven III", prix: 34 };
    const deals = [
      { id: "awin-D17002-404486_02_4069161574214", brand: "PUMA", title: "PUMA Sneakers Caven III Unisexe", sale_price: 39 },
      { id: "awin-D17002-404486_09_4070032660509", brand: "PUMA", title: "PUMA Sneakers Caven III Unisexe", sale_price: 34 },
    ];
    expect(trouverOffrePub(pub, deals)?.id).toBe("awin-D17002-404486_09_4070032660509");
  });
});
