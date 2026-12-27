#!/usr/bin/env node
/**
 * Recette visuelle et fonctionnelle de la campagne soldes (accueil : bannière, vitrine, cartes).
 *
 *   node scripts/recette-soldes.mjs --base=http://localhost:8080 [--out=qa/recette-soldes]
 *        [--largeurs=320,390,1440] [--images-locales] [--chrome=/chemin/chrome] [--rapide]
 *
 * Pour chaque largeur : capture complète, gros plans, et contrôles automatiques
 * (débordement horizontal, textes coupés, produits/mannequin tronqués, tampons hors cadre,
 * boutons superposés, éléments d'un produit associés à un autre, états intermédiaires des
 * animations). Puis contrôles fonctionnels : phases de campagne, favoris, alerte, liens
 * boutique, onglets, survol sans déplacement des voisins, mouvement réduit.
 * Résultat : report.json + report.md + captures JPEG.
 */
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright";

const arg = (k, d) => (process.argv.find((a) => a.startsWith(`--${k}=`)) || "").split("=").slice(1).join("=") || d;
const flag = (k) => process.argv.includes(`--${k}`);
const BASE = arg("base", "http://localhost:8080");
const OUT = arg("out", "qa/recette-soldes");
const CHROME = arg("chrome", "");
const LOCAL = flag("images-locales");
const LARGEURS = arg("largeurs", "320,360,375,390,412,430,768,820,1024,1280,1366,1440,1920").split(",").map(Number);
fs.mkdirSync(OUT, { recursive: true });

const HAUTEUR = (w) => (w < 768 ? Math.round(w * 2.05) : w < 1100 ? Math.round(w * 1.3) : 900);
const resultats = [];
const note = (largeur, controle, ok, detail = "") => {
  resultats.push({ largeur, controle, ok, detail });
  if (!ok) console.log(`✗ [${largeur}] ${controle} ${detail}`);
};

const browser = await chromium.launch(CHROME ? { executablePath: CHROME } : {});
let standIns = [];
if (LOCAL) standIns = fs.readdirSync("public/campagne/produits").map((f) => fs.readFileSync(path.join("public/campagne/produits", f)));

async function contexte(w, extra = {}, gel = true) {
  const tel = w < 768, tactile = w < 1100;
  const ctx = await browser.newContext({ viewport: { width: w, height: HAUTEUR(w) }, deviceScaleFactor: tactile ? 2 : 1, isMobile: tactile, hasTouch: tactile, locale: "fr-FR", timezoneId: "Europe/Paris", ...extra });
  await ctx.addInitScript((gel) => {
    localStorage.setItem("goldealsclub.cookie-consent.v1", JSON.stringify({ analytics: "rejected", marketing: "rejected", decidedAt: new Date().toISOString() }));
    sessionStorage.setItem("pwa-banner-dismissed", "1");
    localStorage.setItem("goldeals_onboarding_done", "true"); // fenêtre d'accueil déjà vue
    // Rotation de la bannière figée pour des captures stables (testée à part, états intermédiaires compris).
    if (gel) document.addEventListener("DOMContentLoaded", () => document.documentElement.setAttribute("data-recette-gel", ""));
  }, gel);
  // Fonctions serveur Vercel absentes du serveur de développement : réponses de production simulées.
  await ctx.route("**/api/alerte-soldes", (r) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ actif: true, ouvert: true }) }));
  if (LOCAL) {
    let k = 0;
    await ctx.route((u) => !/^(localhost|127\.0\.0\.1)/.test(u.host), (r) => {
      if (r.request().resourceType() !== "image") return r.abort();
      return r.fulfill({ status: 200, contentType: "image/webp", body: standIns[k++ % standIns.length] });
    });
  }
  return ctx;
}

async function ouvrir(ctx, phase = "avant", chemin = "/") {
  const page = await ctx.newPage();
  page.on("pageerror", (e) => console.log("  erreur page:", e.message));
  // Écran tactile (téléphone, tablette) : pas de survol, pointeur grossier, comme un vrai appareil.
  if (page.viewportSize().width < 1100) {
    const cdp = await ctx.newCDPSession(page);
    await cdp.send("Emulation.setEmulatedMedia", { features: [{ name: "hover", value: "none" }, { name: "any-hover", value: "none" }, { name: "pointer", value: "coarse" }] });
  }
  await page.goto(`${BASE}${chemin}${chemin.includes("?") ? "&" : "?"}campagne=${phase}`, { waitUntil: "domcontentloaded" });
  if (phase !== "off") await page.waitForSelector(".sd-article", { timeout: 90000 });
  await page.evaluate(() => document.fonts.ready);
  return page;
}

/** Fait défiler toute la page (images paresseuses, sections animées), puis remonte. */
async function parcourir(page) {
  await page.evaluate(async () => {
    const pas = innerHeight * 0.8;
    for (let y = 0; y < document.documentElement.scrollHeight; y += pas) { scrollTo(0, y); await new Promise((r) => setTimeout(r, 140)); }
    scrollTo(0, 0);
  });
  await page.waitForTimeout(600);
  await page.waitForFunction(() => [...document.querySelectorAll(".sd img")].every((i) => i.complete), null, { timeout: 20000 }).catch(() => {});
}

/** Contrôles géométriques, exécutés dans la page. */
function mesurer() {
  const R = (el) => el.getBoundingClientRect();
  const inter = (a, b) => Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
  const dedans = (a, b, tol = 1) => a.left >= b.left - tol && a.right <= b.right + tol && a.top >= b.top - tol && a.bottom <= b.bottom + tol;
  const visible = (el) => { const s = getComputedStyle(el); const r = R(el); return s.visibility !== "hidden" && s.display !== "none" && +s.opacity > 0.05 && r.width > 0 && r.height > 0; };
  const pb = [];
  const W = innerWidth;
  if (document.documentElement.scrollWidth > W + 1) pb.push(`débordement horizontal : ${document.documentElement.scrollWidth}px pour ${W}px`);
  // Bannière : chaque produit est autonome
  const arts = [...document.querySelectorAll(".sd-article")].filter(visible);
  const parties = (a) => [a.querySelector(".sd-zone > a"), a.querySelector(".sd-etiquette"), a.querySelector(".sd-fiche")].filter(Boolean);
  arts.forEach((a, i) => {
    const ra = R(a);
    parties(a).forEach((p) => { if (!dedans(R(p), ra, 6)) pb.push(`bannière : un élément du produit ${i + 1} sort de son ensemble`); });
    const photo = R(a.querySelector(".sd-zone > a")), tag = R(a.querySelector(".sd-etiquette"));
    if (inter(photo, tag) > 0.08 * photo.width * photo.height) pb.push(`bannière : l'étiquette masque le produit ${i + 1}`);
    if (ra.right > W + 1 || ra.left < -1) pb.push(`bannière : produit ${i + 1} tronqué`);
    arts.slice(i + 1).forEach((b, j) => parties(a).forEach((p) => parties(b).forEach((q) => { if (inter(R(p), R(q)) > 2) pb.push(`bannière : produits ${i + 1} et ${i + j + 2} se chevauchent`); })));
  });
  // Mannequin entier, sans chevaucher le titre
  const man = document.querySelector(".sd-mannequin-img");
  if (man && visible(man)) {
    const rm = R(man);
    if (rm.left < -1 || rm.right > W + 1) pb.push(`mannequin coupé (${Math.round(rm.left)}–${Math.round(rm.right)})`);
    [".sd-mot-soldes", ".sd-saison", ".sd-ruban", ".sd-presente", ".sd-rebours", ".sd-actions"].forEach((s) => { const e = document.querySelector(s); if (e && visible(e) && inter(R(e), rm) > 30) pb.push(`mannequin sur ${s}`); });
  }
  const pr = document.querySelector(".sd-presente"), so = document.querySelector(".sd-mot-soldes");
  if (pr && so && R(so).top - R(pr).bottom < 6) pb.push(`« présente » trop près de « Soldes » (${Math.round(R(so).top - R(pr).bottom)}px)`);
  // Vitrine : tampons dans leur case et dans le cadre ; cases et fiches sans chevauchement
  const vitre = document.querySelector(".sd-vitre");
  const pages = document.querySelector(".sd-pages");
  if (vitre && pages) {
    const rv = R(vitre), rp = R(pages);
    const cases = [...document.querySelectorAll(".sd-case")].filter((c) => { const r = R(c); return r.right > rp.left + 2 && r.left < rp.right - 2; });
    cases.forEach((c, i) => {
      const rc = R(c);
      const t = c.querySelector(".sd-tampon");
      if (t && !dedans(R(t), rc, 2)) pb.push(`vitrine : tampon de la case ${i + 1} hors de sa case`);
      if (t && !dedans(R(t), rv, 1)) pb.push(`vitrine : tampon de la case ${i + 1} hors du cadre`);
      const f = c.querySelector(".sd-favori"); if (f && !dedans(R(f), rc, 2)) pb.push(`vitrine : favori de la case ${i + 1} hors de sa case`);
      if (f && t && inter(R(f), R(t)) > 2) pb.push(`vitrine : favori et tampon se chevauchent (case ${i + 1})`);
      const img = c.querySelector(".sd-case-photo img"); if (img && !dedans(R(img), R(c.querySelector(".sd-case-produit")), 2)) pb.push(`vitrine : photo ${i + 1} tronquée`);
      if (img && i === 0) { let e = img.parentElement; while (e && e !== vitre) { const s = getComputedStyle(e); if (s.containerType !== "normal" || s.isolation === "isolate" || (s.zIndex !== "auto" && s.position !== "static") || s.transform !== "none" || +s.opacity < 1 || s.animationName !== "none") { pb.push(`vitrine : la photo ne peut pas se fondre dans la vitre (${e.className})`); break; } e = e.parentElement; } }
      cases.slice(i + 1).forEach((d, j) => { if (inter(rc, R(d)) > 2) pb.push(`vitrine : cases ${i + 1} et ${i + j + 2} se chevauchent`); });
    });
    const tete = [...document.querySelectorAll(".sd-lettrage, .sd-carton-suspendu")];
    tete.forEach((e) => cases.forEach((c, i) => { if (inter(R(e), R(c)) > 2) pb.push(`vitrine : ${e.className} chevauche la case ${i + 1}`); }));
    if (tete.length === 2 && inter(R(tete[0]), R(tete[1])) > 2) pb.push("vitrine : logo et carton se chevauchent");
    // Espaces vides disproportionnés : hauteur de la vitrine / hauteur utile des cases
    const util = cases.length ? Math.max(...cases.map((c) => R(c).bottom)) - Math.min(...cases.map((c) => R(c).top)) : 0;
    if (util && R(pages).height > util * 1.25 + 40) pb.push(`vitrine : espace vide (${Math.round(R(pages).height)}px pour ${Math.round(util)}px de produits)`);
  }
  // Boutons et liens superposés (hors parent/enfant)
  const cliquables = [...document.querySelectorAll(".sd a, .sd button, header a, header button")].filter((e) => visible(e) && (() => { const r = R(e); return r.bottom > 0 && r.top < document.documentElement.scrollHeight; })());
  for (let i = 0; i < cliquables.length; i++) for (let j = i + 1; j < cliquables.length; j++) {
    const a = cliquables[i], b = cliquables[j];
    if (a.contains(b) || b.contains(a)) continue;
    if (a.closest(".sd-pages") && b.closest(".sd-pages") && (() => { const p = R(document.querySelector(".sd-pages")); const ra = R(a), rb = R(b); return ra.right < p.left || ra.left > p.right || rb.right < p.left || rb.left > p.right; })()) continue;
    if (a.closest(".sd-filtres") && b.closest(".sd-filtres")) continue; // piste défilante : les onglets passent sous l'indice
    if (!!a.closest("header") !== !!b.closest("header")) continue; // en-tête collant au-dessus du contenu défilé
    const meme = a.closest(".sd-case, .sd-article");
    if (meme && meme === b.closest(".sd-case, .sd-article") && [a, b].some((e) => e.matches(".sd-case-photo, .sd-zone > a"))) continue; // favori posé sur la photo de son propre produit
    const ar = inter(R(a), R(b));
    if (ar > 6) pb.push(`boutons superposés : « ${(a.textContent || a.getAttribute("aria-label") || "").trim().slice(0, 30)} » / « ${(b.textContent || b.getAttribute("aria-label") || "").trim().slice(0, 30)} »`);
  }
  // En-tête : recherche, favoris et menu (ou liens) visibles en entier
  ["header button[aria-label='Rechercher']", "header a[aria-label='Favoris']"].forEach((sel) => {
    const e = document.querySelector(sel);
    if (!e || !visible(e)) { pb.push(`en-tête : ${sel} absent`); return; }
    const r = R(e); if (r.left < 0 || r.right > W + 1) pb.push(`en-tête : ${sel} hors écran (${Math.round(r.right)}px)`);
  });
  const lignes = [...document.querySelectorAll("header nav a, header button")].filter((e) => visible(e) && !e.closest("[class*='overflow-x-auto']") && !e.closest(".overflow-x-auto"));
  lignes.forEach((e) => { const r = R(e); if (r.right > W + 1) pb.push(`en-tête : « ${(e.textContent || e.getAttribute("aria-label") || "").trim().slice(0, 20)} » hors écran`); });
  // Textes coupés
  document.querySelectorAll(".sd-plaque, .sd-filtre, .sd-ruban, .sd-chez, .sd-annonce span, .sd-rebours-titre, .sd-bloc > span, .sd-carton-suspendu small, .sd-presente, .sd-saison, .sd-stats, .sd-lettrage, .sd-mot-soldes").forEach((e) => {
    if (!visible(e)) return;
    const r = R(e);
    if (e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflow !== "visible") pb.push(`texte coupé : « ${e.textContent.trim().slice(0, 40)} »`);
    if (!e.closest(".sd-filtres-piste") && !e.closest(".sd-pages") && (r.right > W + 1 || r.left < -1)) pb.push(`texte hors écran : « ${e.textContent.trim().slice(0, 40)} »`);
  });
  // Lisibilité : tailles minimales des informations commerciales
  const tailleMin = { ".sd-chez": 11, ".sd-ancien": 13, ".sd-filtre": 13, ".sd-stats": 12.5, ".sd-bloc > span": 11, ".sd-plaque": 11, ".sd-nom-court": 12, ".sd-nom": 15 };
  Object.entries(tailleMin).forEach(([s, min]) => document.querySelectorAll(s).forEach((e) => { const f = parseFloat(getComputedStyle(e).fontSize); if (visible(e) && f < min) pb.push(`texte trop petit : ${s} ${f}px`); }));
  return [...new Set(pb)];
}

/** Données affichées cohérentes : remise ≈ 1 − prix/ancien prix, prix lisibles. */
function donnees() {
  const pb = [];
  const lire = (t) => parseFloat(String(t).replace(/[^\d,]/g, "").replace(",", "."));
  document.querySelectorAll(".sd-article, .sd-case").forEach((c) => {
    const p = c.querySelector(".sd-prix"), a = c.querySelector(".sd-ancien"), r = c.querySelector(".sd-remise");
    if (!p) return;
    const prix = lire(p.getAttribute("aria-label")), ancien = a ? lire(a.textContent.replace("Prix d'origine :", "")) : null;
    const remise = r ? parseInt(r.textContent.replace(/[^\d]/g, ""), 10) : null;
    if (!(prix > 0)) pb.push(`prix illisible (${c.dataset.offre})`);
    if (ancien && remise && Math.abs((1 - prix / ancien) * 100 - remise) > 2.5) pb.push(`remise incohérente ${c.dataset.offre} : ${prix} / ${ancien} / −${remise} %`);
    const lien = c.querySelector("a[rel~='sponsored']");
    if (!lien || !/^https?:\/\//.test(lien.href) || lien.target !== "_blank") pb.push(`lien boutique absent ou invalide (${c.dataset.offre})`);
    else if (/awin1?\.com/.test(lien.href) && !/clickref=/.test(lien.href)) pb.push(`lien Awin sans clickref (${c.dataset.offre})`);
  });
  const ids = [...document.querySelectorAll(".sd-article, .sd-case")].map((e) => e.dataset.offre);
  const doublons = ids.filter((x, i) => ids.indexOf(x) !== i);
  const cartes = [...document.querySelectorAll("[data-offre]")].filter((e) => !e.closest(".sd")).map((e) => e.dataset.offre);
  const repetes = ids.filter((x) => cartes.includes(x));
  if (doublons.length) pb.push(`offres en double dans la zone soldes : ${doublons.join(", ")}`);
  if (repetes.length) pb.push(`offres de la bannière/vitrine répétées plus bas : ${repetes.length}`);
  const sections = [...document.querySelectorAll(".grille-cartes")].map((g) => [...g.querySelectorAll("[data-offre]")].map((e) => e.dataset.offre));
  const tous = sections.flat();
  const dbl = tous.filter((x, i) => tous.indexOf(x) !== i);
  if (dbl.length) pb.push(`offres répétées entre sections : ${[...new Set(dbl)].length}`);
  return pb;
}

const capture = async (cible, nom, opts = {}) => {
  const f = path.join(OUT, `${nom}.jpg`);
  await cible.screenshot({ path: f, type: "jpeg", quality: 82, ...opts });
  return f;
};

// ─────────── 1. Toutes les largeurs ───────────
for (const w of LARGEURS) {
  const ctx = await contexte(w);
  const page = await ouvrir(ctx);
  await parcourir(page);
  await page.evaluate(() => scrollTo(0, 0));
  await page.waitForTimeout(700);
  const pbs = await page.evaluate(mesurer);
  note(w, "mise en page (débordements, chevauchements, textes coupés, tailles)", pbs.length === 0, pbs.join(" | "));
  const d = await page.evaluate(donnees);
  note(w, "données affichées (prix, remises, liens, doublons)", d.length === 0, d.join(" | "));
  await capture(page, `page-${w}`, { fullPage: true });
  await page.addStyleTag({ content: "header{position:relative!important}" }); // gros plans sans l'en-tête collant
  // Gros plans à l'état de repos : transitions coupées le temps des captures (rétablies juste après,
  // les états intermédiaires sont contrôlés ensuite).
  const sansTransition = await page.addStyleTag({ content: "*,*::before,*::after{transition:none!important}" });
  await page.waitForTimeout(300);
  await page.addStyleTag({ content: "[class*='fixed bottom-3 left-3'], [class*='fixed bottom-']{visibility:hidden!important}" }); // boutons flottants hors gros plans
  await capture(page.locator(".sd-affiche"), `banniere-${w}`);
  await capture(page.locator(".sd-vitrine"), `vitrine-${w}`);
  await sansTransition.evaluate((n) => n.remove());

  // États intermédiaires : rotation de la bannière
  await page.evaluate(() => document.activeElement?.blur());
  await page.mouse.move(1, 1);
  const pastille = page.locator(".sd-scene .sd-pastilles button").nth(1);
  if (await pastille.count()) {
    await pastille.scrollIntoViewIfNeeded();
    await pastille.click();
    const inter = [];
    for (const t of [60, 120, 120, 120, 120, 150, 200, 250]) {
      await page.waitForTimeout(t);
      inter.push(...(await page.evaluate(mesurer)).filter((x) => x.startsWith("bannière") || x.startsWith("débordement")));
    }
    note(w, "rotation de la bannière (états intermédiaires)", inter.length === 0, [...new Set(inter)].join(" | "));
    if (w === 390 || w === 1440) {
      await pastille.click();
      await page.waitForTimeout(260);
      await capture(page.locator(".sd-affiche"), `transition-banniere-${w}`);
    }
  }
  // Étiquettes qui se balancent : positions à plusieurs instants
  const bal = [];
  for (let k = 0; k < 4; k++) { await page.waitForTimeout(700); bal.push(...(await page.evaluate(mesurer)).filter((x) => x.includes("étiquette") || x.includes("sort de son ensemble"))); }
  note(w, "balancement des étiquettes", bal.length === 0, [...new Set(bal)].join(" | "));

  // Onglets défilants
  const piste = page.locator(".sd-filtres-piste");
  const info = await piste.evaluate((p) => ({ deborde: p.scrollWidth > p.clientWidth + 2, indice: !document.querySelector(".sd-filtres-suite").hidden }));
  if (info.deborde) note(w, "onglets : indice de défilement visible", info.indice);
  const dernier = page.locator(".sd-filtre").last();
  await dernier.scrollIntoViewIfNeeded();
  await dernier.click();
  await page.waitForTimeout(900);
  const vis = await page.evaluate(() => {
    const p = document.querySelector(".sd-filtres-piste").getBoundingClientRect(), b = document.querySelector(".sd-filtre[aria-selected='true']").getBoundingClientRect();
    return b.left >= p.left - 1 && b.right <= p.right + 1;
  });
  note(w, "onglets : onglet choisi ramené dans la zone visible", vis);
  const apres = await page.evaluate(mesurer);
  note(w, "vitrine après changement d'onglet", apres.length === 0, apres.join(" | "));
  if ([320, 390, 820, 1440].includes(w)) await capture(page.locator(".sd-vitrine"), `vitrine-onglet-${w}`);

  // Pages de la vitrine : glissement (téléphone) ou flèche
  const nav = page.locator(".sd-vitrine .sd-fleche").last();
  if (await nav.isVisible().catch(() => false)) {
    await page.locator(".sd-filtre").first().click();
    await page.waitForTimeout(500);
    await page.evaluate(() => document.querySelector(".sd-pages").scrollBy({ left: innerWidth * 0.45 }));
    await page.waitForTimeout(60);
    const mi = (await page.evaluate(mesurer)).filter((x) => x.startsWith("débordement"));
    await page.waitForTimeout(900);
    const p2 = await page.evaluate(() => { const p = document.querySelector(".sd-pages"); return Math.abs(p.scrollLeft % p.clientWidth) < 2 || Math.abs(p.clientWidth - (p.scrollLeft % p.clientWidth)) < 2; });
    note(w, "vitrine : défilement horizontal aimanté par page", p2 && mi.length === 0, mi.join(" | "));
    if (w === 390) await capture(page.locator(".sd-vitrine"), `vitrine-page2-${w}`);
  }

  // Survol (ordinateur) : aucun déplacement des voisins, bouton visible
  if (w >= 1024) {
    await page.locator(".sd-filtre").first().click();
    await page.waitForTimeout(400);
    const c = page.locator(".sd-case").nth(1);
    await c.scrollIntoViewIfNeeded();
    const avant = await page.evaluate(() => [...document.querySelectorAll(".sd-case")].map((e) => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.width, r.height].map(Math.round).join(); }));
    await c.hover();
    await page.waitForTimeout(450);
    const res = await page.evaluate(() => { const b = document.querySelectorAll(".sd-case")[1].querySelector(".sd-voir"); const s = getComputedStyle(b); return { rects: [...document.querySelectorAll(".sd-case")].map((e) => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.width, r.height].map(Math.round).join(); }), op: s.opacity, fond: s.backgroundColor }; });
    note(w, "survol : aucun déplacement des produits voisins", res.rects.join("|") === avant.join("|"));
    note(w, "survol : bouton « Voir l'offre » mis en avant", +res.op > 0.95 && res.fond === "rgb(106, 32, 39)", `opacité ${res.op}, fond ${res.fond}`);
    if (w === 1440) await capture(page.locator(".sd-vitre"), `survol-${w}`);
  } else {
    const op = await page.evaluate(() => getComputedStyle(document.querySelector(".sd-case .sd-voir")).opacity);
    note(w, "tactile : bouton « Voir l'offre » accessible sans survol", +op > 0.95, `opacité ${op}`);
    const tailles = await page.evaluate(() => [...document.querySelectorAll(".sd a.sd-plaque, .sd .sd-favori, .sd .sd-filtre, .sd .sd-fleche")].filter((e) => e.getBoundingClientRect().width > 0).map((e) => Math.min(e.getBoundingClientRect().width, e.getBoundingClientRect().height)).filter((x) => x < 40).length);
    note(w, "tactile : cibles d'au moins 40 px", tailles === 0, `${tailles} cible(s) trop petite(s)`);
  }

  // En-tête téléphone : recherche directe
  if (w < 768) {
    const champ = page.locator("header button[aria-label^='Rechercher une marque']");
    const okChamp = await champ.isVisible();
    note(w, "en-tête : champ de recherche directe visible", okChamp);
    if (okChamp) {
      await champ.click();
      await page.waitForTimeout(500);
      const ouvert = await page.locator("input[type='search'], input[placeholder*='echerch' i]").first().isVisible().catch(() => false);
      note(w, "en-tête : la recherche s'ouvre", ouvert);
      await page.keyboard.press("Escape");
    }
  }
  await ctx.close();
}

// ─────────── 2. Phases de campagne ───────────
for (const w of [390, 1440]) {
  for (const [phase, attendus, rebours] of [
    ["avant", ["Voir les promotions actuelles", "Découvrir la sélection", "Activer l'alerte soldes"], true],
    ["pendant", ["Voir les offres soldées", "Découvrir les meilleures affaires"], false],
    ["fin", ["Dernière chance", "Découvrir les meilleures affaires"], true],
  ]) {
    const ctx = await contexte(w);
    const page = await ouvrir(ctx, phase);
    const txt = await page.locator(".sd-actions").innerText();
    const manquants = attendus.filter((a) => !txt.toLowerCase().includes(a.toLowerCase()));
    const aRebours = (await page.locator(".sd-rebours").count()) > 0;
    const incoherent = phase === "avant" && /soldées/i.test(await page.locator(".sd-affiche").innerText());
    note(w, `phase « ${phase} » : boutons, compte à rebours et messages`, !manquants.length && aRebours === rebours && !incoherent,
      [manquants.length ? `manque ${manquants.join(", ")}` : "", aRebours !== rebours ? "compte à rebours inattendu" : "", incoherent ? "« soldées » avant le lancement" : ""].filter(Boolean).join(" ; "));
    if (phase !== "avant") await capture(page.locator(".sd-affiche"), `phase-${phase}-${w}`);
    await ctx.close();
  }
  const ctx = await contexte(w);
  const page = await ouvrir(ctx, "off");
  await page.waitForTimeout(2500);
  const sans = (await page.locator(".sd").count()) === 0 && (await page.locator(".sd-annonce").count()) === 0;
  note(w, "campagne désactivée : retour immédiat au thème habituel", sans);
  await ctx.close();
}

// ─────────── 3. Favoris, alerte, liens, mouvement réduit ───────────
{
  const ctx = await contexte(390);
  const page = await ouvrir(ctx);
  await parcourir(page);
  const id = await page.locator(".sd-case").first().getAttribute("data-offre");
  const fav = page.locator(".sd-case").first().locator(".sd-favori");
  await fav.scrollIntoViewIfNeeded();
  await fav.click();
  await page.waitForTimeout(300);
  const presse = await fav.getAttribute("aria-pressed");
  const compteur = await page.evaluate(() => document.querySelector("header a[href='/favorites'] span")?.textContent?.trim());
  await capture(page.locator(".sd-case").first(), "favori-390");
  await page.goto(`${BASE}/favorites?campagne=avant`, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(4000);
  const surPage = (await page.locator(`[data-offre="${id}"]`).count()) > 0;
  note(390, "favoris : ajout depuis la vitrine, compteur et page Favoris cohérents", presse === "true" && compteur === "1" && surPage, `pressé=${presse} compteur=${compteur} page=${surPage}`);
  await page.goto(`${BASE}/?campagne=avant`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector(".sd-case", { timeout: 90000 });
  await page.waitForTimeout(1500);
  const encore = await page.locator(`.sd-case[data-offre="${id}"] .sd-favori`).getAttribute("aria-pressed").catch(() => null);
  note(390, "favoris : état conservé après rechargement", encore === "true", `aria-pressed=${encore}`);

  await page.evaluate(() => scrollTo(0, 0));
  await page.locator(".sd-actions a[href='#alerte-soldes']").click();
  await page.waitForTimeout(1500);
  const alerte = await page.evaluate(() => { const e = document.getElementById("alerte-soldes"); if (!e) return null; const r = e.getBoundingClientRect(); return { vu: r.top < innerHeight && r.bottom > 0, email: !!e.querySelector("input[type='email']") }; });
  note(390, "alerte soldes : le bouton mène au formulaire (e-mail)", !!alerte && alerte.vu && alerte.email, JSON.stringify(alerte));
  await capture(page, "alerte-390");

  const [popup] = await Promise.all([
    page.waitForEvent("popup", { timeout: 8000 }).catch(() => null),
    page.locator(".sd-fiche a.sd-plaque").first().click({ modifiers: [] }).catch(() => null),
  ]);
  const cible = popup ? popup.url() : null;
  note(390, "lien boutique : ouverture dans un nouvel onglet vers l'offre", !!cible && cible !== "about:blank", cible ? cible.slice(0, 90) : "pas d'onglet");
  if (popup) await popup.close();
  await ctx.close();

  // Rotation automatique réelle (sans gel), puis mouvement réduit
  const ctx3 = await contexte(1440, {}, false);
  const p3 = await ouvrir(ctx3);
  await p3.mouse.move(1, 1);
  const r1 = await p3.evaluate(() => [...document.querySelectorAll(".sd-article")].map((e) => e.dataset.offre).join());
  await p3.waitForTimeout(8200);
  const r2 = await p3.evaluate(() => [...document.querySelectorAll(".sd-article")].map((e) => e.dataset.offre).join());
  note(1440, "bannière : rotation automatique des produits (7 s)", r1 !== r2 && !!r2, `${r1} → ${r2}`);
  await p3.hover(".sd-scene .sd-zone");
  const r3 = await p3.evaluate(() => [...document.querySelectorAll(".sd-article")].map((e) => e.dataset.offre).join());
  await p3.waitForTimeout(8200);
  const r4 = await p3.evaluate(() => [...document.querySelectorAll(".sd-article")].map((e) => e.dataset.offre).join());
  note(1440, "bannière : pause au survol", r3 === r4);
  await ctx3.close();

  const ctx2 = await contexte(390, { reducedMotion: "reduce" }, false);
  const p2 = await ouvrir(ctx2);
  const anim = await p2.evaluate(() => getComputedStyle(document.querySelector(".sd-rayons")).animationName);
  const ids1 = await p2.evaluate(() => [...document.querySelectorAll(".sd-article")].map((e) => e.dataset.offre).join());
  await p2.waitForTimeout(8500);
  const ids2 = await p2.evaluate(() => [...document.querySelectorAll(".sd-article")].map((e) => e.dataset.offre).join());
  note(390, "mouvement réduit : rayons immobiles, pas de rotation automatique", anim === "none" && ids1 === ids2, `animation=${anim}`);
  await ctx2.close();
}

// ─────────── 4. Aperçu filmé des interactions (ordinateur et téléphone) ───────────
if (!flag("sans-film")) {
  for (const [w, h] of [[1440, 900], [390, 844]]) {
    const dir = path.join(OUT, `film-${w}`);
    const ctx = await contexte(w, { recordVideo: { dir, size: { width: w < 768 ? 390 : 1280, height: w < 768 ? 844 : 800 } } }, false);
    const page = await ouvrir(ctx);
    await page.waitForTimeout(2500);
    if (w >= 1024) {
      await page.waitForTimeout(6000); // rotation automatique des produits
      await page.mouse.wheel(0, 760); await page.waitForTimeout(1200);
      for (const k of [0, 1, 2, 5]) { await page.locator(".sd-case").nth(k).hover(); await page.waitForTimeout(1100); }
      await page.locator(".sd-case").nth(1).locator(".sd-favori").click(); await page.waitForTimeout(900);
      for (const k of [1, 2, 3, 0]) { await page.locator(".sd-filtre").nth(k).click(); await page.waitForTimeout(1400); }
    } else {
      const sc = page.locator(".sd-scene");
      await sc.scrollIntoViewIfNeeded(); await page.waitForTimeout(800);
      for (let k = 0; k < 2; k++) {
        const b = await sc.boundingBox();
        await page.mouse.move(b.x + b.width * 0.8, b.y + 120); // glissement simulé (le tactile pur n'a pas de geste « swipe »)
        await page.locator(".sd-scene .sd-pastilles button").nth(k + 1).click(); await page.waitForTimeout(1500);
      }
      await page.locator(".sd-vitrine").scrollIntoViewIfNeeded(); await page.waitForTimeout(800);
      await page.locator(".sd-filtre").nth(3).click(); await page.waitForTimeout(1300);
      await page.locator(".sd-filtre").nth(0).click(); await page.waitForTimeout(1300);
      await page.evaluate(() => document.querySelector(".sd-pages").scrollBy({ left: innerWidth, behavior: "smooth" })); await page.waitForTimeout(1500);
      await page.locator(".sd-case .sd-favori").first().click(); await page.waitForTimeout(1000);
    }
    await ctx.close();
    const webm = fs.readdirSync(dir).find((f) => f.endsWith(".webm"));
    if (webm) fs.renameSync(path.join(dir, webm), path.join(OUT, `interactions-${w}.webm`));
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

await browser.close();

// ─────────── Rapport ───────────
const echecs = resultats.filter((r) => !r.ok);
fs.writeFileSync(path.join(OUT, "report.json"), JSON.stringify({ date: new Date().toISOString(), base: BASE, imagesLocales: LOCAL, resultats }, null, 1));
const lignes = [`# Recette campagne soldes`, ``, `${resultats.length - echecs.length}/${resultats.length} contrôles réussis — ${echecs.length} échec(s).`, ``, `| Largeur | Contrôle | Résultat |`, `|---|---|---|`,
  ...resultats.map((r) => `| ${r.largeur} | ${r.controle} | ${r.ok ? "✅" : "❌ " + r.detail.replace(/\|/g, "/")} |`)];
fs.writeFileSync(path.join(OUT, "report.md"), lignes.join("\n"));
console.log(`\n${resultats.length - echecs.length}/${resultats.length} contrôles réussis`);
process.exit(echecs.length ? 1 : 0);
