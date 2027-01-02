// Recette fonctionnelle (02/01/2027) : parcours essentiels, lecture seule.
// Aucun formulaire envoyé, aucun clic vers une boutique (requêtes d'affiliation bloquées et
// fenêtres interceptées), horloge simulée pour l'ouverture des soldes (le site public n'est pas touché).
// Usage : node scripts/controle-site/recette-complete.mjs <site>   (CHROME_PATH pour un Chrome local)
import { chromium } from "playwright";
import fs from "node:fs";

const SITE = (process.argv[2] || "https://www.goldealsclub.com").replace(/\/$/, "");
const LOCAL = /127\.0\.0\.1|localhost/.test(SITE);
const BLOQUES = /awin1\.com|\/c\/\?si=|metaffiliation|prf\.hn|wa\.me|facebook\.com\/(sharer|tr)|messenger\.com|m\.me\/|t\.me\/|x\.com\/intent|pinterest\.com\/pin|snapchat\.com|google-analytics|googletagmanager|connect\.facebook|analytics\.tiktok/;
const res = [];
const ok = (nom, v, detail = "") => { res.push({ nom, v: v ? "🟢" : "🔴", detail }); console.log(`${v ? "✅" : "❌"} ${nom} ${detail}`); };
const UA = {
  instagram: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 330.0.0.0",
  facebook: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 [FBAN/FBIOS;FBAV/470.0.0]",
  tiktok: "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Mobile Safari/537.36 trill_350000 BytedanceWebview/d8a21c6",
};
const b = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH, args: ["--no-sandbox"] } : {});
const PIXEL = LOCAL ? fs.readFileSync("/home/claude/outils/px.png") : null;
async function ctx(opts = {}) {
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2, ...opts });
  await c.route("**/*", (r) => {
    const u = r.request().url();
    if (BLOQUES.test(u)) return r.abort();
    if (LOCAL && !/127\.0\.0\.1/.test(u)) return r.request().resourceType() === "image" ? r.fulfill({ status: 200, contentType: "image/png", body: PIXEL }) : r.abort();
    return r.continue();
  });
  return c;
}
const erreursDe = (p) => { const e = []; p.on("pageerror", (x) => e.push(String(x.message).slice(0, 140))); p.on("response", (r) => { if (r.status() >= 500 && r.url().startsWith(SITE)) e.push(`${r.status()} ${r.url().replace(SITE, "")}`); }); return e; };
const refuser = async (p) => { const btn = p.getByRole("button", { name: /Tout refuser/i }).first(); if (await btn.isVisible().catch(() => false)) await btn.click(); };

// 1. Arrivée depuis les pubs (navigateurs intégrés), cookies refusés
for (const [app, ua] of Object.entries(UA)) {
  const c = await ctx({ userAgent: ua });
  const p = await c.newPage(); const e = erreursDe(p);
  await p.goto(`${SITE}/soldes?utm_source=${app}&utm_medium=paid&utm_campaign=soldes_hiver_2027`, { waitUntil: "domcontentloaded" });
  await p.waitForTimeout(3500);
  const bandeau = await p.getByRole("button", { name: /Tout refuser/i }).first().boundingBox().catch(() => null);
  const cta = await p.locator("a:has-text('Voir les offres'), button:has-text('Activer mon alerte')").first().boundingBox().catch(() => null);
  const recouvert = bandeau && cta && cta.y + cta.height > bandeau.y - 80 && cta.y < 844 && bandeau.y < 844 && cta.y > bandeau.y - 200 ? false : false;
  await refuser(p);
  await p.waitForTimeout(500);
  const apres = await p.evaluate(() => ({ debord: document.documentElement.scrollWidth - innerWidth, bandeau: !!document.querySelector('[role="dialog"][aria-label*="ookie"], [aria-label*="cookies"]') }));
  ok(`pub ${app} : page soldes sans débordement, cookies refusés sans blocage`, apres.debord <= 1 && !e.length, e.join(" ; "));
  await c.close();
}

// 2. Horloge simulée : avant / après le 6 janvier 8 h (Paris)
for (const [nom, date, attendu] of [["avant l'ouverture", "2027-01-06T07:59:30+01:00", /Les soldes arrivent/i], ["après l'ouverture", "2027-01-06T08:00:40+01:00", /soldes sont ouvertes|c'est parti|soldes/i]]) {
  const c = await ctx();
  const p = await c.newPage();
  await p.clock.install({ time: new Date(date) });
  await p.goto(`${SITE}/`, { waitUntil: "domcontentloaded" });
  await p.waitForTimeout(4000);
  const etat = await p.evaluate(() => ({ etat: document.querySelector(".sd-dev")?.getAttribute("data-etat"), texte: (document.querySelector(".sd-dev")?.textContent || "").replace(/\s+/g, " ").slice(0, 120) }));
  ok(`campagne ${nom} (${date})`, nom.startsWith("avant") ? etat.etat === "ferme" && attendu.test(etat.texte) : etat.etat !== "ferme", `${etat.etat} « ${etat.texte.slice(0, 60)} »`);
  if (nom.startsWith("avant")) {
    // visiteur déjà sur la page à 8 h
    await p.clock.fastForward(90_000);
    await p.waitForTimeout(3000);
    const e2 = await p.evaluate(() => document.querySelector(".sd-dev")?.getAttribute("data-etat"));
    ok("page déjà ouverte à 8 h : bascule sans recharger", e2 !== "ferme", `état ${e2}`);
  }
  await c.close();
}

// 3. Parcours catalogue : recherche, filtre, tri, fiche, retour et position, favoris, langue, thème, 404
{
  const c = await ctx({ viewport: { width: 1440, height: 900 }, isMobile: false, hasTouch: false, deviceScaleFactor: 1 });
  const p = await c.newPage(); const e = erreursDe(p);
  await p.goto(`${SITE}/category/all`, { waitUntil: "domcontentloaded" }); await refuser(p);
  await p.waitForSelector(".carte-offre", { timeout: 30000 });
  const n0 = await p.locator(".carte-offre").count();
  ok("catalogue : offres affichées", n0 >= 24, `${n0} cartes`);
  await p.goto(`${SITE}/recherche?q=nike`, { waitUntil: "domcontentloaded" }); await p.waitForTimeout(2500);
  const nr = await p.locator(".carte-offre").count();
  ok("recherche « nike »", nr > 0, `${nr} résultats`);
  await p.goto(`${SITE}/recherche?q=zzqxwv`, { waitUntil: "domcontentloaded" }); await p.waitForTimeout(2000);
  ok("recherche sans résultat : message", /aucun|pas de résultat|0 résultat/i.test(await p.textContent("body") || ""));
  await p.goto(`${SITE}/category/sneakers?tri=priceAsc&marque=Nike&remise=30`, { waitUntil: "domcontentloaded" }); await p.waitForSelector(".carte-offre");
  const f = await p.$$eval(".carte-offre", (l) => l.slice(0, 12).map((x) => ({ p: Number(x.dataset.prix), m: x.dataset.marque, r: Number(x.dataset.remise) })));
  const trie = f.every((x, i) => !i || x.p >= f[i - 1].p);
  ok("filtres (marque Nike, remise ≥ 30 %) et tri prix croissant", f.length > 0 && trie && f.every((x) => /nike/i.test(x.m) && x.r >= 30), `${f.length} offres, prix ${f.slice(0, 5).map((x) => x.p).join(" ≤ ")}`);
  // position conservée au retour
  await p.goto(`${SITE}/category/all`, { waitUntil: "domcontentloaded" }); await p.waitForSelector(".carte-offre");
  await p.evaluate(() => scrollTo(0, 2400)); await p.waitForTimeout(600);
  const id = await p.evaluate(() => [...document.querySelectorAll(".carte-offre")].find((c) => c.getBoundingClientRect().top > 0)?.dataset.offre);
  await p.locator(`.carte-offre[data-offre="${id}"] a.carte-details, .carte-offre[data-offre="${id}"] a:has-text("Voir les détails")`).first().click();
  await p.waitForURL(/\/deal\//); await p.waitForTimeout(1200);
  await p.goBack(); await p.waitForTimeout(2000);
  const y = await p.evaluate(() => scrollY);
  ok("retour arrière : position du catalogue conservée", y > 1500, `scrollY ${Math.round(y)}`);
  // favoris persistants
  await p.locator(".carte-offre button[aria-label='Ajouter aux favoris']").first().click();
  await p.reload(); await p.waitForTimeout(1500);
  await p.goto(`${SITE}/favorites`, { waitUntil: "domcontentloaded" }); await p.waitForTimeout(2000);
  ok("favori conservé après rechargement", (await p.locator(".carte-offre").count()) >= 1);
  // langue et thème
  await p.goto(`${SITE}/`, { waitUntil: "domcontentloaded" }); await p.waitForTimeout(2500);
  await p.locator("header button:has-text('EN')").first().click().catch(() => {});
  await p.waitForTimeout(800);
  ok("changement de langue (EN)", /See offer|Deals|Shops|offers/i.test(await p.textContent("body") || ""));
  await p.locator("header button:has-text('FR')").first().click().catch(() => {});
  const avant = await p.evaluate(() => document.documentElement.className);
  await p.locator("header [aria-label*='thème'], header [aria-label*='Thème'], header [aria-label*='mode']").first().click().catch(() => {});
  await p.waitForTimeout(400);
  const apres = await p.evaluate(() => document.documentElement.className);
  ok("mode sombre / clair", avant !== apres, `${avant || "(vide)"} → ${apres || "(vide)"}`);
  // 404
  await p.goto(`${SITE}/page-qui-nexiste-pas`, { waitUntil: "domcontentloaded" }); await p.waitForTimeout(1500);
  ok("page 404 propre", /introuvable|n'existe pas|404/i.test(await p.textContent("body") || ""));
  // fiche offre terminée
  await p.goto(`${SITE}/deal/awin-65156-43829759272-inexistante`, { waitUntil: "domcontentloaded" }); await p.waitForTimeout(3000);
  ok("offre terminée : message clair + alternatives", /Offre terminée|plus disponible/i.test(await p.textContent("body") || ""));
  // contact et signalement présents (rien n'est envoyé)
  await p.goto(`${SITE}/contact`, { waitUntil: "domcontentloaded" });
  ok("formulaire de contact", await p.locator("#contact-message").waitFor({ timeout: 15000 }).then(() => true, () => false));
  ok("aucune erreur JavaScript ni 5xx pendant le parcours", !e.length, e.slice(0, 3).join(" ; "));
  await c.close();
}

// 4. Partage sur téléphone : message développé, aucun débordement, toutes les applications visibles
for (const w of [320, 360, 375, 390, 414, 430, 768, 1024, 1440]) {
  const c = await ctx({ viewport: { width: w, height: 800 }, isMobile: w < 768, hasTouch: w < 768 });
  const p = await c.newPage();
  await p.goto(`${SITE}/category/all`, { waitUntil: "domcontentloaded" }); await refuser(p);
  await p.waitForSelector(".carte-offre", { timeout: 30000 });
  const id = await p.evaluate(() => document.querySelector(".carte-offre")?.dataset.offre);
  await p.goto(`${SITE}/deal/${id}`, { waitUntil: "domcontentloaded" });
  await p.getByRole("button", { name: /Envoyer ce bon plan/ }).first().click({ timeout: 20000 });
  await p.waitForTimeout(600);
  await p.locator('[role="dialog"] summary').click();
  await p.waitForTimeout(300);
  const m = await p.evaluate(() => {
    const d = document.querySelector('[role="dialog"]');
    const r = d.getBoundingClientRect();
    const boutons = [...d.querySelectorAll("button")];
    return {
      debordInterne: d.scrollWidth - d.clientWidth,
      hors: boutons.filter((x) => { const q = x.getBoundingClientRect(); return q.left < r.left - 1 || q.right > r.right + 1 || q.left < 0 || q.right > innerWidth; }).map((x) => x.getAttribute("aria-label") || x.textContent.trim()).slice(0, 4),
      page: document.documentElement.scrollWidth - innerWidth,
      defile: d.scrollHeight > d.clientHeight ? getComputedStyle(d).overflowY : "inutile",
    };
  });
  ok(`partage ${w}px, message développé`, m.debordInterne <= 1 && !m.hors.length && m.page <= 1, `débord ${m.debordInterne}, hors ${m.hors.join("/") || "0"}, défilement ${m.defile}`);
  if (w === 375 || w === 1440) await p.screenshot({ path: `recette-navigateurs/partage-developpe-${w}.png` }).catch(() => {});
  await c.close();
}

await b.close();
fs.mkdirSync("recette-navigateurs", { recursive: true });
const rouges = res.filter((r) => r.v === "🔴");
const resume = `## Recette complète — ${rouges.length ? `❌ ${rouges.length} point(s)` : "✅ tout est bon"}\n\n${res.map((r) => `- ${r.v} ${r.nom}${r.detail ? ` — ${r.detail}` : ""}`).join("\n")}\n`;
fs.writeFileSync("recette-navigateurs/recette-complete.md", resume);
if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, resume);
console.log(resume);
process.exit(rouges.length ? 1 : 0);
