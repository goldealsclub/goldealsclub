// Recette multi-navigateurs (02/01/2027) : Chromium, Firefox et WebKit (Safari), 8 largeurs d'écran.
// Lecture seule : aucun formulaire envoyé, aucun clic vers une boutique (les domaines d'affiliation et
// de boutiques sont bloqués), aucun partage réel (fenêtres des applications interceptées).
// Usage : node scripts/controle-site/navigateurs.mjs <adresse du site>
import { chromium, firefox, webkit } from "playwright";
import fs from "node:fs";

const SITE = (process.argv[2] || "https://www.goldealsclub.com").replace(/\/$/, "");
const LARGEURS = [320, 375, 390, 414, 768, 1024, 1440, 1920];
const BLOQUES = /awin1\.com|\/c\/\?si=|metaffiliation|prf\.hn|wa\.me|facebook\.com|messenger\.com|m\.me|t\.me|x\.com|pinterest|snapchat|instagram|discord|google-analytics|googletagmanager|connect\.facebook|tiktok/;
const DOSSIER = "recette-navigateurs";
fs.mkdirSync(DOSSIER, { recursive: true });
const anomalies = [];
const notes = [];
const anomalie = (m) => { anomalies.push(m); console.log(`::error::${m}`); };

// CHROME_PATH : essai local avec un Chrome installé (Chromium seulement)
const NAVIGATEURS = process.env.CHROME_PATH ? [["chromium", chromium]] : [["chromium", chromium], ["firefox", firefox], ["webkit", webkit]];
for (const [nom, type] of NAVIGATEURS) {
  const b = await type.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH, args: ["--no-sandbox"] } : {});
  for (const w of LARGEURS) {
    const mobile = w < 768;
    const c = await b.newContext({ viewport: { width: w, height: mobile ? 800 : 900 }, ...(nom !== "firefox" && mobile ? { isMobile: true, hasTouch: true } : {}) });
    await c.route("**/*", (r) => (BLOQUES.test(r.request().url()) ? r.abort() : r.continue()));
    const p = await c.newPage();
    const erreurs = [];
    p.on("pageerror", (e) => erreurs.push(String(e.message).slice(0, 120)));
    const ici = `[${nom} ${w}px]`;
    try {
      // 1re visite : bandeau cookies visible
      await p.goto(SITE + "/", { waitUntil: "domcontentloaded", timeout: 60000 });
      await p.waitForTimeout(3500);
      const bandeau = await p.getByRole("button", { name: /Tout refuser|Refuser/i }).first().isVisible().catch(() => false);
      if (!bandeau) anomalie(`${ici} bandeau cookies absent à la première visite`);
      else await p.getByRole("button", { name: /Tout refuser|Refuser/i }).first().click();
      const debord = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      if (debord > 1) anomalie(`${ici} accueil : débordement horizontal de ${debord} px`);
      // catalogue
      await p.goto(SITE + "/category/all", { waitUntil: "domcontentloaded" });
      await p.waitForSelector(".carte-offre", { timeout: 30000 });
      await p.waitForTimeout(1500);
      const m = await p.evaluate(() => {
        const cartes = [...document.querySelectorAll(".carte-offre")];
        const rangs = new Map();
        for (const c of cartes) { const k = Math.round(c.getBoundingClientRect().top); const a = c.querySelector(".carte-cta")?.getBoundingClientRect().top; if (a != null) rangs.set(k, [...(rangs.get(k) || []), a]); }
        let ecart = 0; for (const v of rangs.values()) ecart = Math.max(ecart, Math.max(...v) - Math.min(...v));
        const coupes = [...document.querySelectorAll(".carte-cta")].filter((a) => { const s = a.querySelector("span:not([aria-hidden])"); if (!s) return false; const ra = a.getBoundingClientRect(), rs = s.getBoundingClientRect(); return rs.left < ra.left + 1 || rs.right > ra.right - 1; }).length;
        return { n: cartes.length, ecart: Math.round(ecart * 10) / 10, coupes, debord: document.documentElement.scrollWidth - innerWidth };
      });
      if (m.ecart > 1) anomalie(`${ici} boutons décalés de ${m.ecart} px`);
      if (m.coupes) anomalie(`${ici} ${m.coupes} bouton(s) « Voir l'offre » au texte coupé`);
      if (m.debord > 1) anomalie(`${ici} catalogue : débordement horizontal de ${m.debord} px`);
      // fiche + partage
      const id = await p.evaluate(() => document.querySelector(".carte-offre")?.dataset.offre);
      await p.goto(`${SITE}/deal/${id}`, { waitUntil: "domcontentloaded" });
      await p.getByRole("button", { name: /Envoyer ce bon plan/ }).first().click({ timeout: 20000 });
      await p.waitForTimeout(800);
      const partage = await p.evaluate(() => { const d = document.querySelector('[role="dialog"]'); if (!d) return null; const r = d.getBoundingClientRect(); return { dehors: [...d.querySelectorAll("button")].filter((x) => { const q = x.getBoundingClientRect(); return q.left < -1 || q.right > innerWidth + 1; }).length, gauche: r.left, droite: innerWidth - r.right, textes: d.textContent }; });
      if (!partage) anomalie(`${ici} fenêtre de partage absente`);
      else {
        if (partage.dehors || partage.gauche < -1 || partage.droite < -1) anomalie(`${ici} fenêtre de partage hors de l'écran`);
        for (const c of ["WhatsApp", "Messenger", "Publier sur Facebook", "Copier le lien"]) if (!partage.textes.includes(c)) anomalie(`${ici} partage : « ${c} » absent`);
      }
      if (w === 390 || w === 1440) await p.screenshot({ path: `${DOSSIER}/${nom}-${w}-partage.png` });
      // contact : page et champs (aucun envoi)
      await p.goto(SITE + "/contact", { waitUntil: "domcontentloaded" });
      if (!(await p.locator("#contact-message").waitFor({ state: "visible", timeout: 15000 }).then(() => true, () => false))) anomalie(`${ici} formulaire de contact absent`);
      if (erreurs.length) anomalie(`${ici} erreurs JavaScript : ${[...new Set(erreurs)].slice(0, 3).join(" ; ")}`);
      notes.push(`${ici} ${m.n} cartes, écart ${m.ecart} px`);
    } catch (e) {
      anomalie(`${ici} parcours interrompu : ${String(e.message).split("\n")[0].slice(0, 160)}`);
      await p.screenshot({ path: `${DOSSIER}/${nom}-${w}-erreur.png` }).catch(() => {});
    }
    await c.close();
  }
  await b.close();
}
const resume = `## Recette navigateurs — ${anomalies.length ? `❌ ${anomalies.length} anomalie(s)` : "✅ tout est bon"}\n\n${[...anomalies.map((a) => `- ❌ ${a}`), ...notes.map((n) => `- ${n}`)].join("\n")}\n`;
console.log(resume);
if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, resume);
process.exit(anomalies.length ? 1 : 0);
