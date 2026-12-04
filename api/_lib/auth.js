// Vérification du mot de passe du tableau de bord (variable Vercel ADMIN_PASSWORD).
import { timingSafeEqual, createHash } from "node:crypto";

/** Renvoie true si la requête est autorisée, sinon répond 401/503 et renvoie false. */
export function autorise(req, res) {
  const attendu = process.env.ADMIN_PASSWORD;
  if (!attendu) { res.status(503).json({ erreur: "ADMIN_PASSWORD n'est pas configuré sur Vercel." }); return false; }
  const donne = String(req.headers["x-admin-password"] || "");
  const h = (v) => createHash("sha256").update(v).digest();
  if (!timingSafeEqual(h(donne), h(attendu))) { res.status(401).json({ erreur: "Mot de passe incorrect." }); return false; }
  return true;
}
