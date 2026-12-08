// Accès à la base Upstash Redis du projet (API REST, sans dépendance).
// Variables installées par l'intégration Vercel : KV_REST_API_URL, KV_REST_API_TOKEN.
export const redisDisponible = () => !!(process.env.KV_REST_API_URL && process.env.KV_REST_API_TOKEN);

/** Exécute une liste de commandes en un seul aller-retour ; renvoie les résultats dans l'ordre. */
export async function pipeline(commandes) {
  if (!commandes.length) return [];
  const r = await fetch(`${process.env.KV_REST_API_URL}/pipeline`, {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.KV_REST_API_TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify(commandes),
    signal: AbortSignal.timeout(10000),
  });
  if (!r.ok) throw new Error(`Redis HTTP ${r.status}`);
  const res = await r.json();
  return res.map((x) => {
    if (x.error) throw new Error(`Redis : ${x.error}`);
    return x.result;
  });
}

/** HGETALL renvoie [clé, valeur, clé, valeur…] : conversion en objet de nombres. */
export const enObjet = (liste) => {
  const o = {};
  for (let i = 0; i < (liste || []).length; i += 2) o[liste[i]] = Number(liste[i + 1]);
  return o;
};
