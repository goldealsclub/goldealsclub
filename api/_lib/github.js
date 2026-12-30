// Lancement d'un workflow GitHub (jeton GITHUB_DISPATCH_TOKEN, limité au dépôt, droit Actions).
const DEPOT = "goldealsclub/goldealsclub";

/** Renvoie { ok, statut, raison }. */
export async function lancerWorkflow(fichier, inputs = {}) {
  const jeton = String(process.env.GITHUB_DISPATCH_TOKEN || "").trim();
  if (!jeton) return { ok: false, statut: 0, raison: "GITHUB_DISPATCH_TOKEN absent" };
  const r = await fetch(`https://api.github.com/repos/${DEPOT}/actions/workflows/${fichier}/dispatches`, {
    method: "POST",
    headers: { authorization: `Bearer ${jeton}`, accept: "application/vnd.github+json", "x-github-api-version": "2022-11-28", "user-agent": "goldealsclub-declencheur" },
    body: JSON.stringify({ ref: "main", inputs }),
    signal: AbortSignal.timeout(10000),
  });
  if (r.status === 204) return { ok: true, statut: 204, raison: "" };
  const t = await r.text();
  return { ok: false, statut: r.status, raison: t.slice(0, 200) };
}
