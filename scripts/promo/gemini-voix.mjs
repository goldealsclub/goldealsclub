/**
 * Voix off Gemini (voix « Puck » par défaut, celle de la vidéo de présentation, préférée par Goldy).
 * Utilisée par scripts/promo/build.mjs et remotion/scripts/generate-concept.mjs.
 */
import fs from "fs";
import { execFileSync } from "child_process";

// lu à chaque appel : un script peut choisir le modèle de voix au moment de parler
const modeles = () => (process.env.GEMINI_TTS_MODEL || "gemini-3.1-flash-tts-preview,gemini-2.5-flash-preview-tts").split(",");
export const CONSIGNE_PRESENTATION = "Voix off d'une publicité TikTok en français. Ton naturel, souriant et dynamique, "
  + "comme un jeune créateur de contenu qui recommande un bon plan à ses amis. Lis uniquement la phrase suivante :\n";
export const ffDuration = (f) => Number(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", f]).toString().trim());
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Lit `text` dans `wav` (silences de début et de fin retirés) ; renvoie la durée en secondes. */
export async function geminiSpeak(text, wav, consigne = CONSIGNE_PRESENTATION) {
  const KEY = process.env.GEMINI_API_KEY;
  const voiceName = process.env.GEMINI_VOICE || "Puck";
  const body = {
    contents: [{ parts: [{ text: consigne + text }] }],
    generationConfig: { responseModalities: ["AUDIO"], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName } } } },
  };
  let last = "";
  // une prise de plusieurs phrases (une par ligne, séparées par des pauses) est plus longue et plus lente à produire
  const lignes = text.split(/\n+/).filter((l) => l.trim()).length;
  for (const model of modeles()) {
    for (let attempt = 1; attempt <= 6; attempt++) {
      // Délai maximal : une requête sans réponse ne bloque plus le rendu.
      let r;
      try {
        r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
          method: "POST", headers: { "x-goog-api-key": KEY, "Content-Type": "application/json" }, body: JSON.stringify(body),
          signal: AbortSignal.timeout(lignes > 1 ? 240000 : 90000),
        });
      } catch (e) {
        last = `${model} : pas de réponse (${e.name})`;
        console.warn(`   ⚠️  voix Gemini, essai ${attempt} : ${last}`);
        continue;
      }
      const j = await r.json().catch(() => ({}));
      last = `${model} → ${r.status} ${(j.error && j.error.message || "").slice(0, 160)}`;
      if (r.status !== 200) console.warn(`   ⚠️  voix Gemini, essai ${attempt} : ${last}`);
      if (r.status === 404 || r.status === 400) break;               // modèle inconnu : modèle suivant
      if (r.status === 401 || r.status === 403) throw new Error(last); // clé refusée
      if (r.status === 429) {
        // Quota du jour épuisé pour ce modèle : inutile d'insister, on passe au modèle suivant.
        // Limite par minute : on attend le délai indiqué par Google.
        const details = (j.error && j.error.details) || [];
        const parJour = details.some((d) => (d.violations || []).some((v) => /PerDay/i.test(v.quotaId || "")));
        if (parJour) { console.warn(`   ⚠️  voix Gemini : quota du jour épuisé pour ${model}, modèle suivant`); break; }
        const delai = Number(String((details.find((d) => d.retryDelay) || {}).retryDelay || "").replace(/s$/, "")) || 15 * attempt;
        await sleep(Math.min(60, delai) * 1000);
        continue;
      }
      if (r.status >= 500) { await sleep(Math.min(60, 15 * attempt) * 1000); continue; }
      const part = (j.candidates?.[0]?.content?.parts || []).find((x) => x.inlineData);
      if (!part) { last = `${model} : pas d'audio`; await sleep(3000); continue; }
      const rate = Number((part.inlineData.mimeType.match(/rate=(\d+)/) || [])[1] || 24000);
      const raw = wav.replace(/\.wav$/, ".pcm");
      fs.writeFileSync(raw, Buffer.from(part.inlineData.data, "base64"));
      execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-f", "s16le", "-ar", String(rate), "-ac", "1", "-i", raw,
        "-af", "silenceremove=start_periods=1:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse", wav]);
      const d = ffDuration(wav);
      // Durée attendue d'après le texte (≈ 14 caractères par seconde) : une prise bien trop
      // longue contient autre chose que la phrase (hésitations, mots ajoutés) et est refaite.
      const attendue = Math.max(1.5, text.length / 14) + (lignes - 1) * 0.9;
      if (d < 0.8 || d > (lignes > 1 ? 55 : 14) || d > attendue * (lignes > 1 ? 2.8 : 1.7)) { // plusieurs phrases : les pauses entre elles sont retirées au découpage
        last = `${model} : durée anormale (${d.toFixed(1)} s pour ${text.length} caractères)`;
        console.warn(`   ⚠️  voix Gemini, essai ${attempt} : ${last}`);
        continue;
      }
      return d;
    }
  }
  throw new Error(last || "Gemini : échec");
}
