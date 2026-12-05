// Préparation d'une photo produit pour la vidéo : fond blanc normalisé (wsrv.nl),
// puis détourage IA (u2net + contrôle d'intégrité) ou, à défaut, détourage classique.
// Partagé par generate-variant.mjs et diag-detourage.mjs (mêmes réglages partout).
import { execFileSync } from "child_process";
import { assertCleanCutout, CUTOUT_LIMITS, padStudioMargin, removeConnectedStudioBackground } from "./studio-cutout.mjs";

export const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";
const AI_CUTOUT_SCRIPT = new URL("./ai_cutout.py", import.meta.url).pathname;
export const AI_CUTOUT = (() => {
  try { execFileSync("python3", ["-c", "import rembg, scipy"], { stdio: "ignore" }); return true; } catch { return false; }
})();

/** Photo normalisée sur fond blanc (PNG), comme envoyée au détourage. */
export async function fetchStudioRaw(rawUrl) {
  const stripped = rawUrl.replace(/^https?:\/\//, "");
  const wsrv = `https://wsrv.nl/?url=${encodeURIComponent(stripped)}` +
    `&w=1500&h=1500&fit=contain&cbg=ffffff&bg=ffffff` +
    `&trim=30&pad=60&sharp=1&output=png&q=94`;
  const r = await fetch(wsrv, { headers: { "User-Agent": UA, Accept: "image/*,*/*", Referer: "https://wsrv.nl/" } });
  if (!r.ok) throw new Error(`wsrv HTTP ${r.status}`);
  return Buffer.from(await r.arrayBuffer());
}

/** Détourage IA seul. Renvoie { buf, metriques } ou lève une erreur avec le motif du refus. */
export function aiCutout(raw) {
  let stderr = "";
  try {
    const buf = execFileSync("python3", [AI_CUTOUT_SCRIPT], { input: raw, maxBuffer: 64 * 1024 * 1024, stdio: ["pipe", "pipe", "pipe"] });
    // Bords anti-crénelés du modèle : un peu plus de semi-transparence tolérée.
    assertCleanCutout(buf, { ...CUTOUT_LIMITS, maxSemiTransparentRatio: 0.06 });
    return { buf, metriques: null };
  } catch (e) {
    stderr = String(e.stderr || "");
    const motif = (stderr.split("\n").find((l) => l && !l.startsWith("METRIQUES") && !/onnxruntime|\[W:|\[I:/.test(l)) || e.message || "").trim();
    const err = new Error(motif.slice(0, 200));
    err.metriques = (stderr.match(/METRIQUES (\{.*\})/) || [])[1];
    throw err;
  }
}

/** Détourage classique (fond clair relié aux bords). */
export function classicCutout(raw) {
  const buf = removeConnectedStudioBackground(padStudioMargin(raw));
  assertCleanCutout(buf);
  return buf;
}

/**
 * Photo détourée prête pour la vidéo : détourage IA doublement vérifié
 * (voir ai_cutout.py). Si l'image est refusée, elle est écartée et la vidéo prend
 * l'article suivant. Il n'y a volontairement plus de méthode de secours sans
 * vérification (incident du 05/12/2026) : sans IA disponible, aucune image n'est
 * acceptée et la vidéo n'est pas publiée.
 */
export async function fetchStudioImage(rawUrl) {
  if (!AI_CUTOUT) throw new Error("détourage IA indisponible (rembg/scipy absents) : image non vérifiable");
  const raw = await fetchStudioRaw(rawUrl);
  return { buf: aiCutout(raw).buf, methode: "ia" };
}
