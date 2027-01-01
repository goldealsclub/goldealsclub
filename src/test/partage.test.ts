import { describe, it, expect } from "vitest";
import { messagePartage, lienPartage, nomProduit, CANAUX } from "@/lib/partage";

const nb = { id: "awin-122628-44425509448", title: "2010", brand: "New Balance", merchant: "Snipes FR", sale_price: 70, original_price: 159.99, category: "sneakers" };

describe("partage d'un bon plan", () => {
  it("lien : fiche publique Goldeals, jamais le lien marchand", () => {
    const l = lienPartage("/deal/awin-122628-44425509448", "whatsapp");
    expect(l).toMatch(/^https:\/\/www\.goldealsclub\.com\/deal\/awin-122628-44425509448\?/);
    expect(l).toContain("utm_source=partage");
    expect(l).toContain("utm_medium=whatsapp");
    expect(l).not.toMatch(/awin1|snipes\./);
  });
  it("message enrichi FR d'après les vraies données", () => {
    const m = messagePartage(nb, "https://x", "fr");
    expect(m).toContain("🔥 Regarde ce bon plan !");
    expect(m).toContain("👟 New Balance 2010");
    expect(m).toMatch(/💰 70 € au lieu de 159,99 €/);
    expect(m).toMatch(/🏷️ −56 % chez Snipes/);
    expect(m).toContain("Découvert sur Goldeals Club 👇\nhttps://x");
  });
  it("EN / ES", () => {
    expect(messagePartage(nb, "u", "en")).toContain("Check out this deal!");
    expect(messagePartage(nb, "u", "es")).toContain("¡Mira esta oferta!");
  });
  it("rien d'inventé : pas de remise sans prix barré", () => {
    const m = messagePartage({ ...nb, original_price: null }, "u", "fr");
    expect(m).not.toMatch(/au lieu de|−\d+ %/);
  });
  it("marque non répétée", () => {
    expect(nomProduit({ ...nb, title: "New Balance 2010 Grey" })).toBe("New Balance 2010 Grey");
  });
  it("Messenger ne prétend pas envoyer : copie puis ouverture", () => {
    const m = CANAUX.find((c) => c.id === "messenger")!;
    expect(m.adresse).toBeUndefined();
    expect(m.copier).toBeDefined();
    expect(CANAUX.find((c) => c.id === "facebook")!.groupe).toBe("public");
  });
});
