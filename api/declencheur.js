// Déclencheur fiable des tâches GitHub (vidéos du jour, catalogue de nuit).
// Pourquoi : les tâches programmées de GitHub partent parfois avec 10 à 15 h de retard
// (le 15/12/2026, les vidéos prévues à 18 h sont parties le 16 à 8 h 46). Les tâches
// programmées de Vercel (vercel.json → crons) partent à l'heure ; elles appellent ici,
// qui lance le workflow GitHub correspondant. Les gardes des workflows empêchent
// toute double publication si GitHub lance aussi sa propre programmation.
// Variable Vercel : GITHUB_DISPATCH_TOKEN (jeton GitHub « fine-grained » limité au dépôt
// goldealsclub/goldealsclub, droit Actions : lecture et écriture).
const DEPOT = "goldealsclub/goldealsclub";
const WORKFLOWS = {
  videos: { fichier: "daily-tiktok-video.yml", inputs: { publish: "true" } },
  catalogue: { fichier: "catalogue-quotidien.yml", inputs: { auto: "true" } },
};

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  const secret = process.env.CRON_SECRET;
  const autorise = secret ? req.headers.authorization === `Bearer ${secret}` : /vercel-cron/i.test(String(req.headers["user-agent"] || ""));
  if (!autorise) return res.status(401).json({ ok: false });

  const quoi = String(req.query?.quoi || "");
  const w = WORKFLOWS[quoi];
  if (!w) return res.status(400).json({ ok: false, erreur: "quoi = videos ou catalogue" });
  const jeton = String(process.env.GITHUB_DISPATCH_TOKEN || "").trim();
  if (!jeton) return res.status(200).json({ ok: false, raison: "GITHUB_DISPATCH_TOKEN absent : seule la programmation GitHub tourne" });

  const r = await fetch(`https://api.github.com/repos/${DEPOT}/actions/workflows/${w.fichier}/dispatches`, {
    method: "POST",
    headers: { authorization: `Bearer ${jeton}`, accept: "application/vnd.github+json", "x-github-api-version": "2022-11-28", "user-agent": "goldealsclub-declencheur" },
    body: JSON.stringify({ ref: "main", inputs: w.inputs }),
    signal: AbortSignal.timeout(10000),
  });
  if (r.status === 204) return res.status(200).json({ ok: true, lance: w.fichier });
  const t = await r.text();
  console.error("declencheur", quoi, r.status, t.slice(0, 200));
  return res.status(502).json({ ok: false, statut: r.status });
}
