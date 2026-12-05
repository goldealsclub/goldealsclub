#!/usr/bin/env node
// Diagnostic du détourage : pour chaque image, enregistre la photo normalisée, le
// détourage IA (ou le motif de refus et ses mesures), le détourage classique et le
// rendu final sur le fond de la vidéo. Usage :
//   node scripts/diag-detourage.mjs <dossier> <url> [<url>…]
//   node scripts/diag-detourage.mjs <dossier> --echantillon=40   (offres du catalogue)
import fs from "fs";
import path from "path";
import { execFileSync } from "child_process";
import { fetchStudioRaw, aiCutout, classicCutout } from "./lib/studio-image.mjs";

const [dossier, ...args] = process.argv.slice(2);
fs.mkdirSync(dossier, { recursive: true });
let cibles = args.filter((a) => !a.startsWith("--")).map((u, i) => ({ id: `url-${i + 1}`, titre: u.slice(0, 80), image: u }));
const ech = args.find((a) => a.startsWith("--echantillon="));
if (ech) {
  const n = +ech.split("=")[1];
  const deals = JSON.parse(fs.readFileSync(path.resolve("../public/deals.json"), "utf8"));
  // Échantillon déterministe réparti sur les catégories et marchands.
  const groupes = new Map();
  for (const d of deals) { const k = `${d.category}|${d.merchant}`; if (!groupes.has(k)) groupes.set(k, []); groupes.get(k).push(d); }
  const listes = [...groupes.values()].map((l) => l.filter((_, i) => i % 97 === 0));
  for (let i = 0; cibles.length < n + (args.length - 1) && listes.some((l) => l[i]); i++)
    for (const l of listes) if (l[i] && cibles.length < n + args.length) cibles.push({ id: l[i].id, titre: `${l[i].brand} ${l[i].title} (${l[i].merchant})`, image: l[i].image_url });
}

// Rendu sur le fond crème de la vidéo, pour juger à l'œil comme dans la publication.
const python = `
import sys
from PIL import Image
im = Image.open(sys.argv[1]).convert("RGBA")
bg = Image.new("RGBA", im.size, (238, 234, 226, 255)); bg.alpha_composite(im); bg.convert("RGB").save(sys.argv[2])
`;
const resultats = [];
for (const c of cibles) {
  const r = { id: c.id, titre: c.titre };
  try {
    const raw = await fetchStudioRaw(c.image);
    fs.writeFileSync(path.join(dossier, `${c.id}-1-photo.png`), raw);
    try {
      const { buf } = aiCutout(raw);
      fs.writeFileSync(path.join(dossier, `${c.id}-2-ia.png`), buf);
      execFileSync("python3", ["-c", python, path.join(dossier, `${c.id}-2-ia.png`), path.join(dossier, `${c.id}-4-rendu-ia.jpg`)]);
      r.ia = "acceptée";
    } catch (e) { r.ia = `refusée : ${e.message}`; }
    try { classicCutout(raw); r.classique = "acceptée"; } catch (e) { r.classique = `refusée : ${e.message}`; }
    // Mesures (y compris pour une image acceptée) : relancées pour les récupérer.
    const { spawnSync } = await import("child_process");
    const p = spawnSync("python3", [new URL("./lib/ai_cutout.py", import.meta.url).pathname], { input: raw, maxBuffer: 64 * 1024 * 1024, env: { ...process.env, CUTOUT_DEBUG: path.join(dossier, `${c.id}-3-controle.jpg`) } });
    try { fs.writeFileSync(path.join(dossier, `${c.id}-5-classique.png`), classicCutout(raw)); execFileSync("python3", ["-c", python, path.join(dossier, `${c.id}-5-classique.png`), path.join(dossier, `${c.id}-6-rendu-classique.jpg`)]); } catch { /* refusée */ }
    const m = String(p.stderr).match(/METRIQUES (\{.*\})/);
    r.mesures = m ? JSON.parse(m[1]) : null;
  } catch (e) { r.erreur = e.message; }
  resultats.push(r);
  console.log(`${r.id} | IA ${r.ia ?? "-"} | classique ${r.classique ?? "-"} | ${r.erreur ?? ""}`);
}
fs.writeFileSync(path.join(dossier, "resultats.json"), JSON.stringify(resultats, null, 1));
