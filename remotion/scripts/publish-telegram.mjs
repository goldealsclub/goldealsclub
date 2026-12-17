#!/usr/bin/env node
/**
 * Publie la vidéo du jour et sa légende (liens cliquables) dans le canal Telegram Goldeals Club.
 *
 * Secrets GitHub :
 *   TELEGRAM_BOT_TOKEN — clé du bot (donnée par @BotFather) ; le bot doit être administrateur du canal
 *   TELEGRAM_CHAT_ID   — nom public du canal (ex. @goldealsclub) ou identifiant numérique (-100…)
 * Sans ces secrets, le script ne fait rien (sortie 0).
 *
 * Usage : node remotion/scripts/publish-telegram.mjs <video.mp4> --style=adidas
 */
import fs from "fs";
import path from "path";

const TOKEN = process.env.TELEGRAM_BOT_TOKEN;
const CHAT = process.env.TELEGRAM_CHAT_ID;
const args = process.argv.slice(2);
const video = args.find((a) => !a.startsWith("--"));
const style = (args.find((a) => a.startsWith("--style=")) || "--style=").slice(8);
const warn = (title, msg) => console.log(`::warning title=${title}::${msg}`);

if (!TOKEN || !CHAT) {
  console.log("ℹ️  TELEGRAM_BOT_TOKEN / TELEGRAM_CHAT_ID absents : publication Telegram désactivée.");
  process.exit(0);
}
if (!video || !fs.existsSync(video)) {
  console.error(`❌ Vidéo introuvable : ${video}`);
  process.exit(1);
}

const captionPath = video.replace(/\.mp4$/, ".txt");
const caption = (fs.existsSync(captionPath)
  ? fs.readFileSync(captionPath, "utf8")
  : "🔥 La sélection du jour Goldeals Club 👉 https://www.goldealsclub.com")
  // Sur Telegram les liens sont cliquables : la ligne d'explication pour Instagram n'a pas lieu d'être.
  .replace(/^.*Sur Instagram les liens ne sont pas cliquables.*\n?/m, "")
  // …ni l'invitation à rejoindre le canal Telegram, puisqu'on y est déjà.
  .replace(/^.*t\.me\/goldealsclub.*\n?/m, "")
  // Liens marqués : les visites venues du canal sont rattachées à Telegram dans le tableau de bord.
  .replace(/(https?:\/\/(?:www\.)?goldealsclub\.com\/deal\/[^\s?#]+)(?![?#])/g, "$1?utm_source=telegram")
  .replace(/(https?:\/\/(?:www\.)?goldealsclub\.com\/video\/[a-z]+)(?![?\w])/g, "$1?utm_source=telegram&utm_medium=social&utm_campaign=video")
  .replace(/https?:\/\/(?:www\.)?goldealsclub\.com\/?(?![\w/?#])/g, "https://goldealsclub.com/telegram")
  .replace(/\n{3,}/g, "\n\n")
  .trim();

const call = async (method, body) => {
  const r = await fetch(`https://api.telegram.org/bot${TOKEN}/${method}`, { method: "POST", body });
  const data = await r.json().catch(() => ({}));
  // Ne jamais afficher l'URL (elle contient la clé du bot).
  if (!data.ok) throw new Error(`${method} → ${data.error_code || r.status} ${data.description || ""}`);
  return data.result;
};

try {
  // Une légende de vidéo Telegram est limitée à 1 024 caractères :
  // au-delà, la vidéo part avec un titre court et la liste complète suit en message.
  const short = caption.length <= 1024;
  const form = new FormData();
  form.append("chat_id", CHAT);
  form.append("supports_streaming", "true");
  form.append("caption", short ? caption : `${caption.split("\n")[0].slice(0, 900)}\n👇 La sélection complète juste en dessous`);
  form.append("video", new Blob([fs.readFileSync(video)], { type: "video/mp4" }), path.basename(video));
  // Coupure réseau (« fetch failed », 08/12/2026) : nouvel essai, mais seulement après avoir
  // vérifié sur la page publique du canal que la vidéo n'est pas déjà partie (pas de doublon).
  const premiereLigne = caption.split("\n")[0].trim();
  const dejaPubliee = async () => {
    const canal = String(CHAT).startsWith("@") ? String(CHAT).slice(1) : "goldealsclub";
    const html = await fetch(`https://t.me/s/${canal}`).then((r) => r.text());
    const aujourdhui = new Date().toLocaleDateString("fr-CA", { timeZone: "Europe/Paris" });
    return html.split("tgme_widget_message_wrap").some((b) => {
      const date = (/<time[^>]*datetime="([^"]+)"/.exec(b) || [])[1];
      return date && new Date(date).toLocaleDateString("fr-CA", { timeZone: "Europe/Paris" }) === aujourdhui
        && b.replace(/<[^>]+>/g, "").includes(premiereLigne.replace(/^🔥\s*/, ""));
    });
  };
  for (let essai = 1; ; essai++) {
    try { await call("sendVideo", form); break; }
    catch (e) {
      if (essai >= 3 || !/fetch failed|ECONNRESET|ETIMEDOUT|socket|5\d\d/i.test(e.message)) throw e;
      await new Promise((r) => setTimeout(r, 20000));
      if (await dejaPubliee().catch(() => false)) { console.log("ℹ️ Telegram : la vidéo était bien partie malgré l'erreur."); break; }
      console.log(`   ⏳ Telegram : ${e.message}, nouvel essai (${essai}/2)`);
    }
  }

  if (!short) {
    const msg = new FormData();
    msg.append("chat_id", CHAT);
    msg.append("text", caption.slice(0, 4096));
    msg.append("link_preview_options", JSON.stringify({ is_disabled: true }));
    await call("sendMessage", msg);
  }
  console.log(`✅ Telegram : vidéo publiée dans ${CHAT} (${style}).`);
} catch (e) {
  warn("Telegram", `Publication Telegram échouée : ${e.message}`);
}
