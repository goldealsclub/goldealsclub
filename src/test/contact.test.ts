import { describe, it, expect, vi, beforeEach } from "vitest";
import handler, { valider } from "../../api/contact.js";

if (!(AbortSignal as any).timeout) (AbortSignal as any).timeout = () => new AbortController().signal;
const rep = () => { const r: any = { code: 0, corps: null }; r.status = (c: number) => { r.code = c; return r; }; r.json = (j: unknown) => { r.corps = j; return r; }; return r; };
const req = (body: unknown) => ({ method: "POST", body, headers: { "x-forwarded-for": "1.2.3.4" } });

describe("formulaire de contact", () => {
  beforeEach(() => { vi.restoreAllMocks(); process.env.BREVO_API_KEY = "test"; delete process.env.KV_REST_API_URL; });
  it("valide les champs", () => {
    expect(valider({ email: "x", message: "court" }).erreurs).toMatchObject({ email: expect.any(String), message: expect.any(String) });
    expect(valider({ email: "a@b.fr", message: "Bonjour, une question." }).erreurs).toEqual({});
    expect(valider({ type: "signalement", offre: "awin-1-2", motif: "prix" }).erreurs).toEqual({});
    expect(valider({ type: "signalement", offre: "awin-1-2" }).erreurs.motif).toBeTruthy();
  });
  it("confirme seulement quand Brevo accepte (messageId)", async () => {
    const f = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(JSON.stringify({ messageId: "<m@x>" }), { status: 201 }));
    const r = rep();
    await handler(req({ email: "a@b.fr", message: "Bonjour, une question." }) as any, r);
    expect(r.code).toBe(200); expect(r.corps.ok).toBe(true);
    const envoi = JSON.parse(String((f.mock.calls[0][1] as RequestInit).body));
    expect(envoi.to[0].email).toBe("contact@goldealsclub.com");
    expect(envoi.replyTo.email).toBe("a@b.fr");
  });
  it("refus de Brevo : erreur, pas de confirmation", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(JSON.stringify({ code: "unauthorized" }), { status: 401 }));
    const r = rep();
    await handler(req({ email: "a@b.fr", message: "Bonjour, une question." }) as any, r);
    expect(r.code).toBe(502); expect(r.corps.ok).toBe(false);
  });
  it("sans clé Brevo : 503 explicite", async () => {
    delete process.env.BREVO_API_KEY;
    const r = rep();
    await handler(req({ email: "a@b.fr", message: "Bonjour, une question." }) as any, r);
    expect(r.code).toBe(503);
  });
  it("robot (champ caché rempli) : rien n'est envoyé", async () => {
    const f = vi.spyOn(globalThis, "fetch");
    const r = rep();
    await handler(req({ email: "a@b.fr", message: "Bonjour, une question.", site: "spam" }) as any, r);
    expect(f).not.toHaveBeenCalled();
  });
  it("échappe le HTML du message", async () => {
    const f = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(JSON.stringify({ messageId: "1" }), { status: 201 }));
    await handler(req({ email: "a@b.fr", message: "<script>alert(1)</script> bonjour" }) as any, rep());
    expect(String((f.mock.calls[0][1] as RequestInit).body)).not.toContain("<script>");
  });
});
