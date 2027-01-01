import { describe, it, expect, vi, beforeAll } from "vitest";
import fs from "node:fs";

// Alertes « Santé des affiliations » (api/affiliations.js) : fetch, Redis et Brevo simulés.
describe("Alertes des affiliations : une alerte par incident, retour à la normale, contrôle en retard", () => {
  const store = new Map<string, Map<string, string>>();
  const kv = new Map<string, string>();
  const mails: string[] = [];
  let rapport = JSON.parse(fs.readFileSync("public/affiliations.json", "utf8"));
  const base = JSON.parse(fs.readFileSync("public/deals.json", "utf8")).slice(0, 200);
  let deals = base;
  beforeAll(() => {
    // jsdom : AbortSignal.timeout absent (présent sur Vercel / Node 18+).
    if (typeof AbortSignal.timeout !== "function") (AbortSignal as unknown as { timeout: () => AbortSignal }).timeout = () => new AbortController().signal;
    process.env.KV_REST_API_URL = "https://redis.test";
    process.env.KV_REST_API_TOKEN = "x";
    process.env.BREVO_API_KEY = "k";
    vi.stubGlobal("fetch", async (u: string, opts: { body?: string } = {}) => {
      const url = String(u);
      const rep = (o: unknown) => ({ ok: true, status: 200, json: async () => o, text: async () => JSON.stringify(o) });
      if (url.includes("/affiliations.json")) return rep(rapport);
      if (url.includes("/deals.json")) return rep(deals);
      if (url.includes("/premium.json")) return rep([]);
      if (url.includes("brevo")) { mails.push(JSON.parse(opts.body || "{}").subject); return rep({}); }
      const cmds = JSON.parse(opts.body || "[]") as string[][];
      return rep(cmds.map(([c, k, ...a]) => {
        if (c === "HGETALL") return { result: [...(store.get(k) || new Map())].flat() };
        if (c === "DEL") { store.delete(k); kv.delete(k); return { result: 1 }; }
        if (c === "HSET") { const m = new Map<string, string>(); for (let i = 0; i < a.length; i += 2) m.set(a[i], a[i + 1]); store.set(k, m); return { result: 1 }; }
        if (c === "SET") { if (a.includes("NX") && kv.has(k)) return { result: null }; kv.set(k, a[0]); return { result: "OK" }; }
        if (c === "GET") return { result: kv.get(k) ?? null };
        return { result: null };
      }));
    });
  });

  it("déroulé complet", async () => {
    const { alertes } = await import("../../api/affiliations.js");
    const matin = Date.parse("2027-01-02T07:15:00Z");
    rapport = { ...rapport, date: new Date(matin - 3600e3).toISOString() };
    const r1 = await alertes({ maintenant: matin });
    expect(r1).toMatchObject({ envoye: true, resume: true });
    expect(await alertes({ maintenant: matin + 3600e3 })).toMatchObject({ envoye: false });
    deals = base.map((d: Record<string, unknown>, i: number) => (i < 3 ? { ...d, id: `awin-122628-9${i}`, source: "awin", affiliate_url: `https://www.snipes.com/p/${i}` } : d));
    expect(await alertes({ maintenant: matin + 2 * 3600e3 })).toMatchObject({ envoye: true, nouveaux: 1 });
    expect(mails.at(-1)).toMatch(/^🔴/);
    expect(await alertes({ maintenant: matin + 3 * 3600e3 })).toMatchObject({ envoye: false });
    deals = base;
    expect(await alertes({ maintenant: matin + 4 * 3600e3 })).toMatchObject({ envoye: true, resolus: 1 });
    expect(mails.at(-1)).toMatch(/résolue/);
    rapport = { ...rapport, date: new Date(matin - 40 * 3600e3).toISOString() };
    expect(await alertes({ maintenant: matin + 5 * 3600e3 })).toMatchObject({ envoye: true, nouveaux: 1 });
  }, 60000);
});
