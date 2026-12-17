#!/usr/bin/env node
/**
 * Vidéos du site, sans Supabase.
 *
 * Prend les vidéos du jour (artefacts du workflow « Daily TikTok video »), en fait une
 * version web légère (540 × 960, sans son) + une affiche (la couverture), puis :
 *   1. les range sur la branche « site-videos » (une seule version, sans historique :
 *      le dépôt ne grossit pas) ;
 *   2. met à jour site-videos.json sur main → Vercel reconstruit le site, et le build
 *      (scripts/fetch-site-videos.mjs) copie ces fichiers dans le site.
 *
 * Une vidéo n'est reprise que si elle a passé les contrôles (fichier .verified),
 * sauf avec FORCE=1. Les thèmes sans nouvelle vidéo gardent la précédente.
 *
 * Usage : node scripts/site-videos/publish.mjs <dossier des artefacts>
 * Env   : GITHUB_TOKEN, GITHUB_REPOSITORY (fournis par GitHub Actions), FORCE=1 (facultatif)
 */
import fs from "fs";
import path from "path";
import { execFileSync } from "child_process";

const inDir = path.resolve(process.argv[2] || "in");
const repo = process.env.GITHUB_REPOSITORY || "goldealsclub/goldealsclub";
const token = process.env.GITHUB_TOKEN;
const force = process.env.FORCE === "1";
const BRANCH = "site-videos";
const LABELS = { pepite: "Pépite du jour", sneakers: "Sneakers", vetements: "Vêtements", accessoires: "Accessoires", enfants: "Enfants" };
const ORDER = Object.keys(LABELS);

const run = (cmd, args, opts = {}) => execFileSync(cmd, args, { stdio: ["ignore", "pipe", "inherit"], ...opts }).toString().trim();
const git = (dir, ...args) => run("git", ["-C", dir, ...args]);

// 1. Vidéos du jour
const files = fs.existsSync(inDir) ? fs.readdirSync(inDir, { recursive: true }).map(String) : [];
const fresh = [];
for (const rel of files.filter((f) => /goldeals-tiktok-[a-z]+-[a-z]+-\d{4}-\d{2}-\d{2}\.mp4$/.test(f))) {
  const [, theme, style, date] = path.basename(rel).match(/goldeals-tiktok-([a-z]+)-([a-z]+)-(\d{4}-\d{2}-\d{2})\.mp4$/);
  if (!LABELS[theme]) continue;
  const full = path.join(inDir, rel);
  const verified = fs.existsSync(full.replace(/\.mp4$/, ".verified"));
  if (!verified && !force) { console.log(`⏭️  ${theme} : vidéo non validée, ignorée`); continue; }
  fresh.push({ theme, style, date, full });
}
if (!fresh.length) { console.log("Aucune nouvelle vidéo pour le site."); process.exit(0); }

/**
 * Produits montrés dans la vidéo, dans l'ordre (fichier .deals.json écrit par
 * remotion/scripts/generate-variant.mjs) : la page « Vu en vidéo » (/video) les affiche,
 * pour qu'un visiteur venu d'une vidéo retrouve exactement ce qu'il a vu.
 */
function offresDeLaVideo(fichierVideo) {
  try {
    const liste = JSON.parse(fs.readFileSync(fichierVideo.replace(/\.mp4$/, ".deals.json"), "utf8"));
    return (Array.isArray(liste) ? liste : [])
      .filter((d) => d && typeof d.id === "string" && /^[\w.:-]{1,160}$/.test(d.id))
      .slice(0, 8)
      .map((d) => ({ id: d.id, titre: String(d.title || "").slice(0, 120), marque: String(d.brand || "").slice(0, 60) }));
  } catch {
    return [];
  }
}

// 2. Contenu actuel de la branche (pour garder les thèmes non renouvelés)
const work = fs.mkdtempSync("/tmp/site-videos-");
const remote = process.env.SITE_VIDEOS_REMOTE
  || (token ? `https://x-access-token:${token}@github.com/${repo}.git` : `https://github.com/${repo}.git`);
let current = [];
try {
  run("git", ["clone", "-q", "--depth", "1", "-b", BRANCH, remote, path.join(work, "old")]);
  current = JSON.parse(fs.readFileSync(path.join(work, "old", "manifest.json"), "utf8")).videos || [];
} catch { console.log("ℹ️  branche site-videos absente : création"); }

const out = path.join(work, "new");
fs.mkdirSync(out);
const entries = new Map(current.map((v) => [v.theme, v]));
for (const v of current) {
  for (const f of [v.video, v.poster]) {
    const src = path.join(work, "old", f);
    if (fs.existsSync(src)) fs.copyFileSync(src, path.join(out, f));
  }
}

// 3. Versions web
for (const v of fresh) {
  const base = `${v.theme}-${v.date}`;
  const video = `${base}.mp4`;
  const poster = `${base}.jpg`;
  run("ffmpeg", ["-y", "-loglevel", "error", "-i", v.full, "-vf", "scale=540:960:flags=lanczos", "-an",
    "-c:v", "libx264", "-preset", "slow", "-crf", "30", "-pix_fmt", "yuv420p", "-movflags", "+faststart", path.join(out, video)]);
  const cover = v.full.replace(/\.mp4$/, ".cover.jpg");
  if (fs.existsSync(cover)) {
    run("ffmpeg", ["-y", "-loglevel", "error", "-i", cover, "-vf", "scale=540:960", "-q:v", "4", path.join(out, poster)]);
  } else {
    run("ffmpeg", ["-y", "-loglevel", "error", "-ss", "1", "-i", v.full, "-frames:v", "1", "-vf", "scale=540:960", "-q:v", "4", path.join(out, poster)]);
  }
  const old = entries.get(v.theme);
  if (old && old.video !== video) for (const f of [old.video, old.poster]) fs.rmSync(path.join(out, f), { force: true });
  entries.set(v.theme, { theme: v.theme, label: LABELS[v.theme], date: v.date, style: v.style, video, poster, offres: offresDeLaVideo(v.full) });
  const kb = Math.round(fs.statSync(path.join(out, video)).size / 1024);
  console.log(`✅ ${v.theme} (${v.date}) : version web ${kb} Ko`);
}

// Ordre qui tourne chaque jour : le site en montre 3, chaque thème passe à son tour.
const day = Math.floor(Date.now() / 86400000);
const videos = ORDER.map((_, i) => ORDER[(i + day) % ORDER.length]).filter((t) => entries.has(t)).map((t) => entries.get(t));
const manifest = { updatedAt: new Date().toISOString(), branch: BRANCH, videos };
fs.writeFileSync(path.join(out, "manifest.json"), JSON.stringify(manifest, null, 2) + "\n");
// Vercel lit le vercel.json de la branche poussée : sans lui, il tente de construire le
// site à partir de cette branche (qui n'a que des vidéos) et envoie un mail d'échec.
fs.writeFileSync(path.join(out, "vercel.json"), JSON.stringify({ git: { deploymentEnabled: false } }) + "\n");

// 4. Branche sans historique (force-push d'un seul commit)
git(out, "init", "-q", "-b", BRANCH);
git(out, "config", "user.name", "github-actions[bot]");
git(out, "config", "user.email", "41898282+github-actions[bot]@users.noreply.github.com");
git(out, "add", "-A");
git(out, "commit", "-q", "-m", `Vidéos du site (${videos.map((v) => `${v.theme} ${v.date}`).join(", ")})`);
run("git", ["-C", out, "push", "-q", "-f", remote, `${BRANCH}:${BRANCH}`]);
console.log(`📦 Branche ${BRANCH} : ${videos.length} vidéos`);

// 5. site-videos.json sur main → reconstruction du site par Vercel
const target = path.resolve("site-videos.json");
const before = fs.existsSync(target) ? fs.readFileSync(target, "utf8") : "";
const json = JSON.stringify(manifest, null, 2) + "\n";
if (before === json) { console.log("site-videos.json inchangé"); process.exit(0); }
fs.writeFileSync(target, json);
const root = path.dirname(target);
git(root, "config", "user.name", "github-actions[bot]");
git(root, "config", "user.email", "41898282+github-actions[bot]@users.noreply.github.com");
git(root, "add", "site-videos.json");
git(root, "commit", "-q", "-m", `Vidéos du site : ${videos.map((v) => v.label).join(", ")}`);
for (let i = 1; i <= 5; i++) {
  try {
    run("git", ["-C", root, "pull", "-q", "--rebase", "origin", "main"]);
    run("git", ["-C", root, "push", "-q", "origin", "HEAD:main"]);
    console.log("🚀 site-videos.json publié sur main (Vercel reconstruit le site)");
    process.exit(0);
  } catch (e) {
    console.log(`… envoi sur main refusé (essai ${i}/5), nouvel essai`);
    execFileSync("sleep", [String(5 * i)]);
  }
}
console.log("::error title=Vidéos du site::impossible d'envoyer site-videos.json sur main");
process.exit(1);
