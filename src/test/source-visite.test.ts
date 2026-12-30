import { describe, it, expect, beforeEach } from "vitest";
import { buildAwinUrl, sourceVisite } from "@/lib/track-click";

const AWIN = "https://www.awin1.com/cread.php?awinmid=20945&awinaffid=2806680&ued=https%3A%2F%2Fexample.com";

const aller = (chemin: string) => window.history.replaceState(null, "", chemin);

describe("source de la visite dans les liens Awin", () => {
  beforeEach(() => {
    sessionStorage.clear();
    aller("/");
  });

  it("garde l'utm_source de la page d'arrivée pour toute la session", () => {
    aller("/cadeaux?utm_source=pub_meta&utm_medium=paid&utm_campaign=noel-2026");
    expect(sourceVisite()).toBe("pub_meta");
    aller("/deal/abc");
    expect(sourceVisite()).toBe("pub_meta");
  });

  it("ajoute clickref2 = source aux liens Awin, sans toucher clickref", () => {
    aller("/cadeaux?utm_source=pub_tiktok");
    const u = new URL(buildAwinUrl(AWIN, "deal-1"));
    expect(u.searchParams.get("clickref2")).toBe("pub_tiktok");
    expect(u.searchParams.get("clickref")).toMatch(/^deal-1__/);
  });

  it("sans source connue, pas de clickref2", () => {
    const u = new URL(buildAwinUrl(AWIN, "deal-2"));
    expect(u.searchParams.has("clickref2")).toBe(false);
  });

  it("nettoie la source (caractères et longueur)", () => {
    aller("/?utm_source=" + encodeURIComponent("Insta<script>gram") + "x".repeat(40));
    expect(sourceVisite()).toMatch(/^[a-z0-9_-]{1,30}$/);
  });

  it("ne modifie pas les liens qui ne sont pas Awin", () => {
    aller("/?utm_source=pub_meta");
    expect(buildAwinUrl("https://www.snipes.fr/p/1", "deal-3")).toBe("https://www.snipes.fr/p/1");
  });
});

import { source as sourceTrafic } from "../../api/_lib/trafic.js";
describe("sources de visite : publicités payantes à part", () => {
  it("garde pub_instagram, pub_facebook et pub_tiktok séparés du trafic naturel", () => {
    expect(sourceTrafic("pub_instagram", null)).toBe("pub_instagram");
    expect(sourceTrafic("pub_facebook", null)).toBe("pub_facebook");
    expect(sourceTrafic("pub_tiktok", null)).toBe("pub_tiktok");
    expect(sourceTrafic("instagram", null)).toBe("instagram");
    expect(sourceTrafic(null, "https://l.instagram.com/")).toBe("instagram");
  });
});
