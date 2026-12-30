import { describe, it, expect, beforeEach, vi, afterEach } from "vitest";

/** Recette avant lancement de la pub (31/12/2026) : traceurs après accord, bon bouton d'alerte, défilement. */

const scriptsAwin = () => [...document.querySelectorAll("script")].filter((s) => s.src.includes("dwin1.com"));

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  document.querySelectorAll("script").forEach((s) => s.remove());
  vi.resetModules();
});
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

describe("Awin MasterTag : seulement après accord", () => {
  it("n'est plus chargé d'office par index.html", async () => {
    const fs = await import("node:fs");
    expect(fs.readFileSync("index.html", "utf8")).not.toContain("dwin1.com");
  });

  it("aucun chargement sans choix, ni après un refus", async () => {
    const consent = await import("@/lib/cookie-consent");
    const { installerMasterTag } = await import("@/lib/awin-mastertag");
    installerMasterTag();
    expect(scriptsAwin()).toHaveLength(0);
    consent.saveConsent({ analytics: false, marketing: false });
    expect(scriptsAwin()).toHaveLength(0);
  });

  it("chargé une seule fois après « Tout accepter »", async () => {
    const consent = await import("@/lib/cookie-consent");
    const { installerMasterTag } = await import("@/lib/awin-mastertag");
    installerMasterTag();
    consent.saveConsent({ analytics: true, marketing: true });
    consent.saveConsent({ analytics: true, marketing: true });
    expect(scriptsAwin()).toHaveLength(1);
  });

  it("chargé dès l'ouverture quand l'accord a déjà été donné", async () => {
    const consent = await import("@/lib/cookie-consent");
    consent.saveConsent({ analytics: true, marketing: false });
    const { installerMasterTag } = await import("@/lib/awin-mastertag");
    installerMasterTag();
    expect(scriptsAwin()).toHaveLength(1);
  });
});

describe("état de l'alerte soldes (pas de faux bouton au chargement)", () => {
  it("inconnu à la première visite, puis gardé pour la visite", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2027-01-02T10:00:00+01:00"));
    const f = vi.fn(async () => ({ ok: true, json: async () => ({ actif: true, ouvert: true }) }));
    vi.stubGlobal("fetch", f);
    const m = await import("@/components/AlerteSoldes");
    expect(m.etatAlerteConnu()).toBeNull();
    expect(await m.alerteOuverte()).toBe(true);
    expect(m.etatAlerteConnu()).toBe(true);
    expect(await m.alerteOuverte()).toBe(true);
    expect(f).toHaveBeenCalledTimes(1);
  });

  it("service fermé ou injoignable : faux, sans erreur", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("réseau"); }));
    const m = await import("@/components/AlerteSoldes");
    expect(await m.alerteOuverte()).toBe(false);
    expect(m.etatAlerteConnu()).toBe(false);
  });

  it("après la fin des inscriptions : faux sans appel réseau", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2027-01-07T10:00:00+01:00"));
    const f = vi.fn();
    vi.stubGlobal("fetch", f);
    const m = await import("@/components/AlerteSoldes");
    expect(m.etatAlerteConnu()).toBe(false);
    expect(await m.alerteOuverte()).toBe(false);
    expect(f).not.toHaveBeenCalled();
  });
});

describe("défilement vers le formulaire", () => {
  it("position cible : haut de l'élément moins la marge, jamais négative", async () => {
    const { positionCible } = await import("@/lib/defilement");
    expect(positionCible(500, 1000)).toBe(1488);
    expect(positionCible(500, 1000, 61)).toBe(1439);
    expect(positionCible(-2000, 100)).toBe(0);
  });

  it("aucun champ en focus (pas de clavier sur téléphone), la section reçoit le focus", async () => {
    vi.useFakeTimers();
    const { allerVers, EVT_PREPARER_DEFILEMENT } = await import("@/lib/defilement");
    const scroll = vi.fn();
    vi.stubGlobal("scrollTo", scroll);
    const prep = vi.fn();
    window.addEventListener(EVT_PREPARER_DEFILEMENT, prep);
    document.body.innerHTML = '<div id="alerte-soldes"><input type="email" /></div>';
    const el = document.getElementById("alerte-soldes")!;
    allerVers(el);
    vi.advanceTimersByTime(2000);
    expect(prep).toHaveBeenCalledTimes(1);
    expect(scroll).toHaveBeenCalled();
    expect(document.activeElement).toBe(el);
    expect(document.activeElement?.tagName).not.toBe("INPUT");
  });
});
