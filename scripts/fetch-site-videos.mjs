#!/usr/bin/env node
/**
 * Build du site : copie les vidéos de la section « En vidéo » dans public/videos/.
 *
 * site-videos.json (mis à jour chaque jour par le workflow « Vidéos du site ») liste les
 * fichiers rangés sur la branche « site-videos » du dépôt. On les télécharge ici, au
 * build : Vercel les sert ensuite comme n'importe quel fichier du site (plus de Supabase).
 * public/videos/manifest.json ne liste que les vidéos bien téléchargées. Ce script
 * n'échoue jamais : au pire, la section vidéo est simplement masquée.
 */
import fs from "fs";
import path from "path";

const REPO = "goldealsclub/goldealsclub";
const outDir = path.resolve("public/videos");
fs.mkdirSync(outDir, { recursive: true });
const writeManifest = (videos) =>
  fs.writeFileSync(path.join(outDir, "manifest.json"), JSON.stringify({ videos }, null, 2) + "\n");

let src;
try {
  src = JSON.parse(fs.readFileSync("site-videos.json", "utf8"));
} catch {
  console.log("ℹ️  site-videos.json absent : pas de vidéos sur le site");
  writeManifest([]);
  process.exit(0);
}

const branch = src.branch || "site-videos";
const ok = [];
for (const v of src.videos || []) {
  try {
    for (const f of [v.video, v.poster]) {
      if (!/^[a-z0-9-]+\.(mp4|jpg)$/.test(f)) throw new Error(`nom de fichier inattendu : ${f}`);
      const dest = path.join(outDir, f);
      if (fs.existsSync(dest) && fs.statSync(dest).size > 0) continue;
      const r = await fetch(`https://raw.githubusercontent.com/${REPO}/${branch}/${f}`, { signal: AbortSignal.timeout(30000) });
      if (!r.ok) throw new Error(`${f} → HTTP ${r.status}`);
      fs.writeFileSync(dest, Buffer.from(await r.arrayBuffer()));
    }
    ok.push(v);
  } catch (e) {
    console.log(`⚠️  vidéo ${v.theme} non copiée (${e.message})`);
  }
}
writeManifest(ok);
console.log(`🎬 Vidéos du site : ${ok.length}/${(src.videos || []).length} copiées`);
