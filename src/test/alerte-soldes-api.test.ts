import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

/**
 * Fonction /api/alerte-soldes de bout en bout, avec Brevo, Redis, le site et GitHub SIMULÉS
 * (fetch intercepté) : aucun e-mail réel, aucune donnée réelle.
 */

type Rep = { status: number; body: unknown };
const OUVERTURE = Date.parse("2027-01-06T07:00:00Z");

function redisMemoire() {
  const kv = new Map<string, string>();
  const h = new Map<string, Map<string, string>>();
  const hash = (k: string) => { if (!h.has(k)) h.set(k, new Map()); return h.get(k)!; };
  const exec = (c: string[]) => {
    const [cmd, k, ...a] = c;
    switch (cmd) {
      case "SET": { if (a.includes("NX") && kv.has(k)) return null; kv.set(k, a[0]); return "OK"; }
      case "DEL": { const x = kv.delete(k) || h.delete(k); return x ? 1 : 0; }
      case "HSET": { for (let i = 0; i < a.length; i += 2) hash(k).set(a[i], a[i + 1]); return a.length / 2; }
      case "HSETNX": { if (hash(k).has(a[0])) return 0; hash(k).set(a[0], a[1]); return 1; }
      case "HGETALL": return [...hash(k)].flat();
      default: throw new Error("commande non simulée " + cmd);
    }
  };
  return { kv, h, exec };
}

function monde({ statsDebut = "2027-01-06T07:02:00Z", brevoEnvoi = 201 }: { statsDebut?: string; brevoEnvoi?: number } = {}) {
  const redis = redisMemoire();
  const envois: { to: string[] }[] = [];
  const notifs: string[] = [];
  const marques = ["Nike", "adidas", "New Balance", "Puma", "ASICS", "Vans"];
  const deals = marques.flatMap((brand, i) => [40, 41, 42, 43].map((p) => ({ id: `${i}-${p}`, brand, title: `${brand} ${p}`, category: "sneakers", gender: "homme", image_url: "x.jpg", sale_price: 70, original_price: 140, discount_percent: 50, sizes: [`EU ${p}`], merchant: "Snipes" })));
  const contacts = [{ email: "a@test.fr", attributes: { ALERTE_GENRE: "homme", ALERTE_POINTURE: "42" } }, { email: "b@test.fr", attributes: { ALERTE_GENRE: "homme" } }];
  const fetchSimule = vi.fn(async (url: string, init: RequestInit = {}) => {
    const u = String(url);
    const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { "content-type": "application/json" } });
    if (u.startsWith("https://redis.test/pipeline")) return json(JSON.parse(String(init.body)).map((c: string[]) => ({ result: redis.exec(c) })));
    if (u.includes("/stats.json")) return json({ debut: statsDebut, maj: "2027-01-06T08:10+00:00", offres: deals.length > 3000 ? deals.length : 3500 });
    if (u.includes("/deals.json")) return json(Array.from({ length: 3500 }, (_, i) => deals[i % deals.length] && { ...deals[i % deals.length], id: `d${i}` }));
    if (u.includes("/contacts/lists?")) return json({ lists: [{ id: 7, name: "Alerte soldes" }] });
    if (u.includes("/contacts/lists/7/contacts")) return json({ contacts });
    if (u.endsWith("/contacts/lists/7")) return json({ uniqueSubscribers: contacts.length });
    if (u.endsWith("/smtp/email")) {
      const b = JSON.parse(String(init.body));
      if (b.messageVersions) { if (brevoEnvoi >= 300) return json({ message: "erreur" }, brevoEnvoi); envois.push({ to: b.messageVersions.map((v: { to: { email: string }[] }) => v.to[0].email) }); return json({ messageIds: [] }, 201); }
      notifs.push(b.subject); return json({}, 201);
    }
    throw new Error("appel non simulé " + u);
  });
  return { redis, envois, notifs, fetchSimule, contacts };
}

async function appeler(query: Record<string, string>, { method = "GET", headers = {} as Record<string, string> } = {}): Promise<Rep> {
  const { default: handler } = await import("../../api/alerte-soldes.js");
  let rep: Rep = { status: 0, body: null };
  const res = { setHeader: () => {}, status(s: number) { rep.status = s; return this; }, json(b: unknown) { rep.body = b; return this; }, send(b: unknown) { rep.body = b; return this; }, end() { return this; } };
  await handler({ method, query, headers: { authorization: "Bearer secret", ...headers }, body: {} }, res);
  return rep;
}

// jsdom ne fournit pas AbortSignal.timeout (Node, oui) : équivalent pour les tests.
if (!("timeout" in AbortSignal)) (AbortSignal as unknown as { timeout: () => AbortSignal }).timeout = () => new AbortController().signal;

beforeEach(() => {
  vi.resetModules();
  vi.stubEnv("BREVO_API_KEY", "cle-test");
  vi.stubEnv("CRON_SECRET", "secret");
  vi.stubEnv("ADMIN_PASSWORD", "admin-test");
  vi.stubEnv("KV_REST_API_URL", "https://redis.test");
  vi.stubEnv("KV_REST_API_TOKEN", "t");
  vi.useFakeTimers({ toFake: ["Date"] });
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.useRealTimers(); });

describe("/api/alerte-soldes : envoi programmé (simulé)", () => {
  it("avant l'ouverture : rien ne part", async () => {
    const m = monde(); vi.stubGlobal("fetch", m.fetchSimule);
    vi.setSystemTime(OUVERTURE - 60000);
    const r = await appeler({ envoi: "1" });
    expect((r.body as { statut: string }).statut).toBe("hors_fenetre");
    expect(m.envois).toHaveLength(0);
  });

  it("catalogue de la nuit : envoi en attente ; administrateur prévenu après 9 h 30", async () => {
    const m = monde({ statsDebut: "2027-01-06T01:20:00Z" }); vi.stubGlobal("fetch", m.fetchSimule);
    vi.setSystemTime(OUVERTURE + 60 * 60000);
    expect(((await appeler({ envoi: "1" })).body as { statut: string }).statut).toBe("attente_catalogue");
    expect(m.notifs).toHaveLength(0);
    vi.setSystemTime(OUVERTURE + 160 * 60000);
    await appeler({ envoi: "1" });
    expect(m.notifs[0]).toMatch(/catalogue des soldes n'est pas prêt/);
    expect(m.envois).toHaveLength(0);
  });

  it("catalogue d'après 8 h : chacun reçoit un e-mail ; le passage suivant n'en renvoie aucun", async () => {
    const m = monde(); vi.stubGlobal("fetch", m.fetchSimule);
    vi.setSystemTime(OUVERTURE + 90 * 60000);
    const r1 = await appeler({ envoi: "1" });
    expect((r1.body as { statut: string }).statut).toBe("envoye");
    expect(m.envois.flatMap((e) => e.to).sort()).toEqual(["a@test.fr", "b@test.fr"]);
    await appeler({ envoi: "1" });
    expect(m.envois).toHaveLength(1);
    expect(m.redis.kv.has("as27:verrou")).toBe(false); // verrou libéré
  });

  it("Brevo en panne : échec temporaire, verrou libéré, envoi réussi au passage suivant", async () => {
    const m = monde({ brevoEnvoi: 503 }); vi.stubGlobal("fetch", m.fetchSimule);
    vi.setSystemTime(OUVERTURE + 90 * 60000);
    expect(((await appeler({ envoi: "1" })).body as { statut: string }).statut).toBe("partiel");
    expect(m.redis.kv.has("as27:verrou")).toBe(false);
    const m2 = monde(); m2.redis.h.set("as27:etat", m.redis.h.get("as27:etat")!);
    vi.stubGlobal("fetch", m2.fetchSimule);
    vi.resetModules();
    vi.setSystemTime(OUVERTURE + 120 * 60000);
    await appeler({ envoi: "1" });
    expect(m2.envois.flatMap((e) => e.to).sort()).toEqual(["a@test.fr", "b@test.fr"]);
  });

  it("appel sans le secret des tâches programmées : refusé", async () => {
    const m = monde(); vi.stubGlobal("fetch", m.fetchSimule);
    expect((await appeler({ envoi: "1" }, { headers: { authorization: "Bearer faux" } })).status).toBe(401);
  });
});

describe("/api/alerte-soldes : administration", () => {
  it("simulation : bilan complet, aucun e-mail envoyé, aucun état écrit", async () => {
    const m = monde(); vi.stubGlobal("fetch", m.fetchSimule);
    vi.setSystemTime(OUVERTURE - 86400000);
    const r = await appeler({ action: "simulation" }, { method: "POST", headers: { "x-admin-password": "admin-test" } });
    const b = r.body as { statut: string; bilan: { aTraiter: number } };
    expect(b.statut).toBe("simulation");
    expect(b.bilan.aTraiter).toBe(2);
    expect(m.envois).toHaveLength(0);
    expect(m.redis.h.get("as27:etat")?.size || 0).toBe(0);
  });

  it("suivi : inscrits, états et catalogue ; mot de passe exigé", async () => {
    const m = monde(); vi.stubGlobal("fetch", m.fetchSimule);
    vi.setSystemTime(OUVERTURE - 86400000);
    expect((await appeler({ suivi: "1" })).status).toBe(401);
    const r = await appeler({ suivi: "1" }, { headers: { "x-admin-password": "admin-test" } });
    const b = r.body as { inscrits: number; envois: { en_attente_ou_cours: number }; campagne: { statut: string } };
    expect(b.inscrits).toBe(2);
    expect(b.envois.en_attente_ou_cours).toBe(2);
    expect(b.campagne.statut).toBe("en_attente_ouverture");
  });

  it("relance des envois avant l'ouverture : refusée", async () => {
    const m = monde(); vi.stubGlobal("fetch", m.fetchSimule);
    vi.setSystemTime(OUVERTURE - 3600000);
    expect((await appeler({ action: "relance" }, { method: "POST", headers: { "x-admin-password": "admin-test" } })).status).toBe(409);
  });
});
