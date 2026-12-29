/**
 * Aperçus des vidéos des soldes avant les rendus définitifs (demande de Goldy du 27/12, 20 h 38) :
 * repérage des musiques libres sur Pixabay, extraits musicaux, échantillons de voix.
 * Piloté par apercus/commande.json ; résultats déposés sur la branche « apercus-soldes ». Rien n'est publié.
 */
import fs from "fs";
import path from "path";
import { execFileSync } from "child_process";
import { geminiSpeak } from "../promo/gemini-voix.mjs";

const OUT = process.env.OUT || "sortie-apercus";
fs.mkdirSync(OUT, { recursive: true });
const cmd = JSON.parse(fs.readFileSync("apercus/commande.json", "utf8"));
const UA = { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131 Safari/537.36",
  "Accept-Language": "fr-FR,fr;q=0.9,en;q=0.8", Accept: "text/html,application/xhtml+xml" };
const journal = [];
const log = (s) => { console.log(s); journal.push(s); };

async function page(url) {
  const r = await fetch(url, { headers: UA });
  const t = await r.text();
  return { statut: r.status, html: t };
}

/** Extrait les morceaux d'une page Pixabay (recherche ou fiche) : titre, lien, mp3, Content ID, IA. */
function morceaux(html) {
  const res = [];
  const mp3 = [...new Set((html.match(/https:\\?\/\\?\/cdn\.pixabay\.com\\?\/(?:download\\?\/)?audio\\?\/[^"'\s<>]+?\.mp3[^"'\s<>]*/g) || []).map((u) => u.replace(/\\\//g, "/").replace(/\\u0026/g, "&").replace(/&amp;/g, "&")))];
  // blocs JSON des morceaux (le site embarque ses données dans la page)
  const blocs = html.match(/\{[^{}]*"(?:audioUrl|previewUrl|contentUrl|audio)"[^{}]*\}/g) || [];
  for (const b of blocs) res.push(b.slice(0, 600));
  return { mp3, blocs: res.slice(0, 60), contentId: (html.match(/Content ID[^<"]{0,40}/g) || []).slice(0, 20), ia: (html.match(/AI[- ]generated|Généré par (?:une )?IA/gi) || []).length };
}

if (cmd.action === "reperage") {
  const bilan = {};
  for (const u of [...(cmd.recherches || []).map((q) => `https://pixabay.com/music/search/${encodeURIComponent(q)}/`), ...(cmd.pages || [])]) {
    try {
      const { statut, html } = await page(u);
      const m = morceaux(html);
      bilan[u] = { statut, taille: html.length, ...m };
      log(`${statut} ${u} : ${m.mp3.length} mp3, ${m.blocs.length} blocs, Content ID ${m.contentId.length}, IA ${m.ia}`);
      if (!fs.existsSync(path.join(OUT, "exemple.html"))) fs.writeFileSync(path.join(OUT, "exemple.html"), html);
    } catch (e) { log(`ERREUR ${u} : ${e.message}`); }
  }
  fs.writeFileSync(path.join(OUT, "reperage.json"), JSON.stringify(bilan, null, 1));
}

if (cmd.action === "musique") {
  // télécharge chaque morceau retenu et mesure son volume seconde par seconde (pour placer les extraits)
  for (const m of cmd.morceaux || []) {
    const f = path.join(OUT, `${m.id}.mp3`);
    execFileSync("curl", ["-sSfL", "-A", UA["User-Agent"], "-e", "https://pixabay.com/", "-o", f, m.mp3]);
    const d = Number(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", f]).toString().trim());
    const r = execFileSync("ffmpeg", ["-hide_banner", "-nostats", "-i", f, "-af", "ebur128=peak=none:framelog=verbose", "-f", "null", "-"], { stdio: ["ignore", "pipe", "pipe"] });
    log(`${m.id} : ${d.toFixed(1)} s`);
  }
}
if (cmd.action === "voix") {
  // échantillons de voix off : quelques répliques, plusieurs voix, une consigne de « réclame » rétro
  for (const v of cmd.voix || []) {
    process.env.GEMINI_VOICE = v.nom;
    for (const l of cmd.repliques || []) {
      const wav = path.join(OUT, `voix-${v.id}-${l.id}.wav`);
      try {
        const d = await geminiSpeak(l.texte, wav, cmd.consigne + (l.ton ? ` ${l.ton}` : "") + " Lis uniquement la phrase suivante :\n");
        execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-i", wav, "-ar", "44100", "-b:a", "160k", wav.replace(/\.wav$/, ".mp3")]);
        fs.unlinkSync(wav);
        log(`voix ${v.id} (${v.nom}) ${l.id} : ${d.toFixed(2)} s`);
      } catch (e) { log(`voix ${v.id} ${l.id} : ÉCHEC ${e.message}`); }
    }
  }
}
/** Écoute une prise et renvoie sa transcription (contrôle automatique : je ne peux pas l'écouter moi-même). */
async function ecoute(fichier) {
  const b64 = fs.readFileSync(fichier).toString("base64");
  const body = { contents: [{ parts: [{ inlineData: { mimeType: fichier.endsWith(".wav") ? "audio/wav" : "audio/mpeg", data: b64 } },
    { text: "Transcris exactement ce qui est dit, en français, sans rien corriger. Puis une ligne : le ton est-il naturel ? Y a-t-il un défaut (mot déformé, pause étrange, rire, respiration forcée, ton robotique) ? Format : TEXTE: … | AVIS: …" }] }] };
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${process.env.MODELE_ECOUTE || "gemini-3.5-flash-lite"}:generateContent`, {
    method: "POST", headers: { "x-goog-api-key": process.env.GEMINI_API_KEY, "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const j = await r.json();
  return (j.candidates?.[0]?.content?.parts || []).map((p) => p.text || "").join(" ").replace(/\s+/g, " ").trim();
}
const sansAccent = (t) => t.replace(/€/g, " euros").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

if (cmd.action === "modeles") {
  // modèles de voix disponibles avec la clé du projet, et leur quota gratuit ce soir (une phrase d'essai chacun)
  const r = await fetch("https://generativelanguage.googleapis.com/v1beta/models?pageSize=300", { headers: { "x-goog-api-key": process.env.GEMINI_API_KEY } });
  const noms = ((await r.json()).models || []).map((m) => m.name.replace("models/", "")).filter((n) => /tts|audio|speech/i.test(n));
  log(`modèles de voix : ${noms.join(", ")}`);
  for (const n of noms) {
    const body = { contents: [{ parts: [{ text: "Dis simplement : Bonjour." }] }], generationConfig: { responseModalities: ["AUDIO"], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: "Algieba" } } } } };
    const q = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${n}:generateContent`, { method: "POST", headers: { "x-goog-api-key": process.env.GEMINI_API_KEY, "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const j = await q.json().catch(() => ({}));
    log(`${n} → ${q.status} ${(j.error?.message || "").slice(0, 120)}`);
  }
}

if (cmd.action === "voix_b") {
  if (cmd.modele) process.env.GEMINI_TTS_MODEL = cmd.modele;
  // prises de la voix de la campagne, contrôlées : si un mot clé manque à l'écoute (« soldats » pour « soldes »…), la prise est refaite
  fs.mkdirSync(path.join(OUT, "voix"), { recursive: true });
  process.env.GEMINI_VOICE = cmd.voix;
  for (const l of cmd.repliques) {
    const wav = path.join(OUT, "voix", `${l.id}.wav`);
    let ok = false;
    for (let essai = 1; essai <= (cmd.essais || 3) && !ok; essai++) {
      try {
        const d = await geminiSpeak(l.texte, wav, `${cmd.consigne} ${cmd.tons[l.ton]}${l.note ? " " + l.note : ""} ${l.texte.includes("\n") ? "Lis uniquement les phrases suivantes, dans l'ordre :" : "Lis uniquement la phrase suivante :"}\n`);
        const avis = await ecoute(wav);
        const texte = sansAccent((avis.split("|")[0] || ""));
        const manque = (l.mots || []).filter((m) => !texte.includes(sansAccent(m)));
        log(`${l.id} essai ${essai} : ${d.toFixed(2)} s · ${avis}${manque.length ? ` · MANQUE : ${manque.join(", ")}` : ""}`);
        ok = manque.length === 0 && !/soldat/.test(texte);
      } catch (e) { log(`${l.id} essai ${essai} : ÉCHEC ${e.message}`); break; }
    }
    if (fs.existsSync(wav)) execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-i", wav, "-ar", "44100", "-b:a", "192k", wav.replace(/\.wav$/, ".mp3")]);
  }
}

if (cmd.action === "controle_voix") {
  // contrôle des prises (je ne peux pas les écouter) : transcription exacte et remarques d'un relecteur
  const liste = cmd.fichiers ? cmd.fichiers : fs.readdirSync("voix-precedentes").filter((x) => /^voix-[AB]-e\d-(debut|fin)\.mp3$/.test(x)).sort().map((x) => path.join("voix-precedentes", x));
  for (const f of liste) {
    const b64 = fs.readFileSync(f).toString("base64");
    const body = { contents: [{ parts: [{ inlineData: { mimeType: "audio/mpeg", data: b64 } }, { text: cmd.question || "Transcris exactement ce qui est dit (en français), puis en une ligne : le ton est-il naturel ou artificiel, y a-t-il un défaut audible (mot ajouté, coupure, prononciation, bruit) ? Réponds au format : TEXTE: … | AVIS: …" }] }] };
    try {
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${process.env.MODELE_ECOUTE || "gemini-3.5-flash-lite"}:generateContent`, { method: "POST",
        headers: { "x-goog-api-key": process.env.GEMINI_API_KEY, "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const j = await r.json();
      log(`${f} → ${(j.candidates?.[0]?.content?.parts || []).map((p) => p.text || "").join(" ").replace(/\s+/g, " ").trim() || r.status + " " + JSON.stringify(j.error || {}).slice(0, 200)}`);
    } catch (e) { log(`${f} → erreur ${e.message}`); }
  }
}
fs.writeFileSync(path.join(OUT, "journal.txt"), journal.join("\n") + "\n");
