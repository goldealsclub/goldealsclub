// Inscription à la newsletter « Les 10 meilleures baisses de la semaine » (Brevo).
// GET  → { actif } : le formulaire ne s'affiche que si la clé Brevo est installée.
// POST { email, source } → ajoute le contact à la liste Brevo « Newsletter Goldeals Club ».
// Variables Vercel : BREVO_API_KEY (obligatoire), BREVO_LIST_ID (facultatif : sinon la
// liste est retrouvée par son nom, ou créée).
const BREVO = "https://api.brevo.com/v3";
const NOM_LISTE = "Newsletter Goldeals Club";
const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,190}\.[a-z]{2,24}$/i;

const cle = () => String(process.env.BREVO_API_KEY || "").trim();
const appel = (chemin, init = {}) =>
  fetch(BREVO + chemin, {
    ...init,
    headers: { "api-key": cle(), accept: "application/json", "content-type": "application/json", ...(init.headers || {}) },
    signal: AbortSignal.timeout(8000),
  });

let listeEnCache = null;
async function idListe() {
  if (process.env.BREVO_LIST_ID) return Number(process.env.BREVO_LIST_ID);
  if (listeEnCache) return listeEnCache;
  for (let offset = 0; offset < 500; offset += 50) {
    const r = await appel(`/contacts/lists?limit=50&offset=${offset}`);
    if (!r.ok) throw new Error(`listes ${r.status}`);
    const j = await r.json();
    const l = (j.lists || []).find((x) => x.name === NOM_LISTE);
    if (l) return (listeEnCache = l.id);
    if ((j.lists || []).length < 50) break;
  }
  const d = await appel("/contacts/folders?limit=1");
  const dossier = d.ok ? (await d.json()).folders?.[0]?.id : null;
  const c = await appel("/contacts/lists", { method: "POST", body: JSON.stringify({ name: NOM_LISTE, folderId: dossier || 1 }) });
  if (!c.ok) throw new Error(`création liste ${c.status}`);
  return (listeEnCache = (await c.json()).id);
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method === "GET") return res.status(200).json({ actif: !!cle() });
  if (req.method !== "POST") return res.status(405).end();
  if (!cle()) return res.status(503).json({ ok: false, erreur: "indisponible" });

  let b = req.body;
  if (typeof b === "string") { try { b = JSON.parse(b); } catch { b = {}; } }
  const email = String(b?.email || "").trim().toLowerCase();
  if (!EMAIL.test(email)) return res.status(400).json({ ok: false, erreur: "email" });
  // Champ piège invisible : rempli = robot.
  if (b?.site) return res.status(200).json({ ok: true });
  const source = String(b?.source || "site").replace(/[^\w-]/g, "").slice(0, 40);

  try {
    const liste = await idListe();
    const r = await appel("/contacts", {
      method: "POST",
      body: JSON.stringify({ email, listIds: [liste], updateEnabled: true, attributes: { SOURCE: source } }),
    });
    if (r.ok || r.status === 204) return res.status(200).json({ ok: true });
    const t = await r.text();
    // Attribut SOURCE absent du compte Brevo : on réessaie sans lui.
    if (r.status === 400 && /attribute/i.test(t)) {
      const r2 = await appel("/contacts", { method: "POST", body: JSON.stringify({ email, listIds: [liste], updateEnabled: true }) });
      if (r2.ok || r2.status === 204) return res.status(200).json({ ok: true });
    }
    console.error("newsletter", r.status, t.slice(0, 200));
    return res.status(502).json({ ok: false, erreur: "brevo" });
  } catch (e) {
    console.error("newsletter", e.message);
    return res.status(502).json({ ok: false, erreur: "brevo" });
  }
}
