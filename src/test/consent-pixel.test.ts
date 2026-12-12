import { describe, it, expect, beforeEach, vi } from "vitest";

const KEY = "goldealsclub.cookie-consent.v1";

async function charger(pixelId = "1234567890") {
  vi.resetModules();
  vi.stubEnv("VITE_META_PIXEL_ID", pixelId);
  const consent = await import("@/lib/cookie-consent");
  const pixel = await import("@/lib/meta-pixel");
  return { consent, pixel };
}

const scriptsMeta = () => [...document.querySelectorAll("script")].filter((s) => s.src.includes("connect.facebook.net"));

beforeEach(() => {
  localStorage.clear();
  document.head.querySelectorAll("script").forEach((s) => s.remove());
  delete (window as { fbq?: unknown }).fbq;
  delete (window as { _fbq?: unknown })._fbq;
  vi.unstubAllEnvs();
});

describe("consentement cookies", () => {
  it("sans choix : tout est refusé et le bandeau s'affiche", async () => {
    const { consent } = await charger();
    const etat = consent.readConsent();
    expect(etat.analytics).toBe("unset");
    expect(etat.marketing).toBe("unset");
    expect(consent.consentPending(etat)).toBe(true);
    expect(consent.hasAnalyticsConsent()).toBe(false);
    expect(consent.hasMarketingConsent()).toBe(false);
  });

  it("un ancien choix (sans la catégorie publicité) redemande l'accord publicité", async () => {
    localStorage.setItem(KEY, JSON.stringify({ analytics: "accepted", decidedAt: new Date().toISOString() }));
    const { consent } = await charger();
    const etat = consent.readConsent();
    expect(etat.analytics).toBe("accepted");
    expect(etat.marketing).toBe("unset");
    expect(consent.consentPending(etat)).toBe(true);
  });

  it("un choix de plus de 6 mois est redemandé", async () => {
    const vieux = new Date(Date.now() - 200 * 24 * 3600 * 1000).toISOString();
    localStorage.setItem(KEY, JSON.stringify({ analytics: "accepted", marketing: "accepted", decidedAt: vieux }));
    const { consent } = await charger();
    expect(consent.consentPending(consent.readConsent())).toBe(true);
    expect(consent.hasMarketingConsent()).toBe(false);
  });

  it("les deux finalités se choisissent séparément", async () => {
    const { consent } = await charger();
    consent.saveConsent({ analytics: true, marketing: false });
    expect(consent.hasAnalyticsConsent()).toBe(true);
    expect(consent.hasMarketingConsent()).toBe(false);
    expect(consent.consentPending(consent.readConsent())).toBe(false);
  });
});

describe("pixel Meta", () => {
  it("ne charge rien sans accord publicité", async () => {
    const { consent, pixel } = await charger();
    consent.saveConsent({ analytics: true, marketing: false });
    pixel.metaPageView("/");
    pixel.metaViewContent({ id: "awin-1-2", sale_price: 50 });
    pixel.metaClicBoutique("awin-1-2");
    expect(window.fbq).toBeUndefined();
    expect(scriptsMeta()).toHaveLength(0);
  });

  it("se charge après accord et envoie PageView, ViewContent et ClicBoutique", async () => {
    const { consent, pixel } = await charger("999");
    consent.saveConsent({ analytics: false, marketing: true });
    pixel.metaPageView("/");
    pixel.metaViewContent({ id: "awin-1-2", title: "Air Max", category: "sneakers", sale_price: 59.9 });
    pixel.metaClicBoutique("awin-1-2");
    expect(scriptsMeta()).toHaveLength(1);
    const appels = (window.fbq as unknown as { queue: unknown[][] }).queue;
    expect(appels).toContainEqual(["set", "autoConfig", false, "999"]);
    expect(appels).toContainEqual(["init", "999"]);
    expect(appels).toContainEqual(["track", "PageView"]);
    const vc = appels.find((a) => a[1] === "ViewContent") as unknown[];
    expect(vc[2]).toMatchObject({ content_ids: ["awin-1-2"], content_type: "product", value: 59.9, currency: "EUR" });
    expect(appels.find((a) => a[1] === "ClicBoutique")?.[2]).toMatchObject({ content_ids: ["awin-1-2"] });
  });

  it("ne suit pas les pages d'administration", async () => {
    const { consent, pixel } = await charger();
    window.history.pushState({}, "", "/admin/kpi");
    try {
      consent.saveConsent({ analytics: true, marketing: true });
      pixel.metaPageView("/admin/kpi");
      expect(window.fbq).toBeUndefined();
    } finally {
      window.history.pushState({}, "", "/");
    }
  });

  it("le retrait de l'accord coupe l'envoi", async () => {
    const { consent, pixel } = await charger("777");
    consent.saveConsent({ analytics: true, marketing: true });
    pixel.metaPageView("/");
    consent.saveConsent({ analytics: true, marketing: false });
    const q = (window.fbq as unknown as { queue: unknown[][] }).queue;
    expect(q).toContainEqual(["consent", "revoke"]);
    const avant = q.length;
    pixel.metaClicBoutique("awin-9");
    expect(q.length).toBe(avant);
  });

  it("sans identifiant de pixel, rien n'est chargé", async () => {
    const { consent, pixel } = await charger("");
    consent.saveConsent({ analytics: true, marketing: true });
    pixel.metaPageView("/");
    expect(scriptsMeta()).toHaveLength(0);
  });
});
