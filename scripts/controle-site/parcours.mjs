// Contrôle du parcours client sur le site en ligne (ajouté le 14/12/2026).
//
// Un vrai navigateur (Chromium) parcourt goldealsclub.com comme un visiteur, sur téléphone et
// sur ordinateur, et vérifie ce que le client voit réellement : les tests du catalogue ne
// voyaient ni les cartes masquées sur mobile, ni les images Superdry cassées, ni l'en-tête
// qui réapparaissait en pleine descente.
//
// Aucun clic n'est fait vers les boutiques (pas de faux clics d'affiliation) et les cookies
// de mesure sont refusés (pas de visites comptées dans les statistiques).
//
// Usage : node scripts/controle-site/parcours.mjs [https://www.goldealsclub.com]
// Sortie : code 1 si une anomalie est trouvée ; résumé dans $GITHUB_STEP_SUMMARY ;
// captures dans controle-site/ (envoyées comme artefact par le workflow).
import fs from "fs";
import { chromium, devices } from "playwright";

const SITE = (process.argv[2] || "https://www.goldealsclub.com").replace(/\/$/, "");
const DOSSIER = "controle-site";
fs.mkdirSync(DOSSIER, { recursive: true });

const anomalies = [];
const notes = [];
const anomalie = (msg) => { anomalies.push(msg); console.log(`::error::${msg}`); };
const note = (msg) => { notes.push(msg); console.log(msg); };
const attendre = (ms) => new Promise((r) => setTimeout(r, ms));

// État de départ d'un visiteur : cookies de mesure refusés, fenêtres d'accueil déjà vues.
const ETAT_INITIAL = () => {
  localStorage.setItem("goldealsclub.cookie-consent.v1", JSON.stringify({ analytics: "rejected", marketing: "rejected", decidedAt: new Date().toISOString() }));
  localStorage.setItem("goldeals_onboarding_done", "true");
  sessionStorage.setItem("pwa-banner-dismissed", "1");
};

async function nouvellePage(browser, appareil, nom) {
  const context = await browser.newContext({ ...appareil, locale: "fr-FR" });
  await context.addInitScript(ETAT_INITIAL);
  const page = await context.newPage();
  page.on("pageerror", (e) => anomalie(`[${nom}] erreur JavaScript : ${String(e.message || e).slice(0, 200)}`));
  return page;
}

async function capture(page, nom) {
  try { await page.screenshot({ path: `${DOSSIER}/${nom}.png`, fullPage: false }); } catch { /* sans capture */ }
}

async function fermerFenetres(page) {
  for (const texte of ["Tout refuser", "Passer cette étape", "Pas maintenant"]) {
    const b = page.getByRole("button", { name: texte });
    if (await b.count()) await b.first().click({ timeout: 2000 }).catch(() => {});
  }
}

// Fait défiler la page pour déclencher le chargement des images, puis compte les cartes.
async function cartesVisibles(page) {
  for (let i = 0; i < 8; i++) { await page.mouse.wheel(0, 900); await attendre(350); }
  await attendre(2500);
  return page.evaluate(() => {
    const cartes = [...document.querySelectorAll("[data-marchand]")];
    const imgs = cartes.map((c) => c.querySelector("img")).filter(Boolean);
    return {
      cartes: cartes.length,
      chargees: imgs.filter((i) => i.complete && i.naturalWidth > 0).length,
      marchands: [...new Set(cartes.map((c) => c.dataset.marchand))],
    };
  });
}

// Lisibilité des cartes : le titre et le prix soldé doivent se détacher du fond de la carte
// (le 14/12/2026, dans la section sombre « Nike » de l'accueil, ils étaient écrits en clair
// sur fond clair : seul le prix barré se voyait).
async function lisibilite(page, nom, ou) {
  const pbs = await page.evaluate(() => {
    const rgba = (c) => { const m = /rgba?\(([^)]+)\)/.exec(c || ""); if (!m) return null; const [r, g, b, a = 1] = m[1].split(",").map(Number); return { r, g, b, a }; };
    const fond = (el) => {
      for (let e = el; e; e = e.parentElement) { const c = rgba(getComputedStyle(e).backgroundColor); if (c && c.a > 0.5) return c; }
      return { r: 255, g: 255, b: 255, a: 1 };
    };
    const lum = ({ r, g, b }) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
    const contraste = (el) => {
      const bg = fond(el); const t = rgba(getComputedStyle(el).color) || { r: 0, g: 0, b: 0, a: 1 };
      const m = { r: t.r * t.a + bg.r * (1 - t.a), g: t.g * t.a + bg.g * (1 - t.a), b: t.b * t.a + bg.b * (1 - t.a) };
      const [l1, l2] = [lum(m), lum(bg)].sort((x, y) => y - x);
      return (l1 + 0.05) / (l2 + 0.05);
    };
    const out = [];
    for (const carte of [...document.querySelectorAll("[data-marchand]")].slice(0, 60)) {
      const titre = carte.querySelector("h3");
      const prix = [...carte.querySelectorAll("span,p,div")].find((e) => e.children.length === 0 && /^\d[\d\s]*,\d\d\s?€$/.test(e.textContent.trim()) && !getComputedStyle(e).textDecorationLine.includes("line-through"));
      if (titre && contraste(titre) < 3) out.push(`titre illisible « ${titre.textContent.trim().slice(0, 40)} »`);
      if (!prix) out.push(`prix soldé absent (${carte.dataset.offre})`);
      else if (contraste(prix) < 3) out.push(`prix soldé illisible (${prix.textContent.trim()}, ${carte.dataset.offre})`);
    }
    return out;
  });
  if (pbs.length) anomalie(`[${nom}] ${ou} : ${pbs.length} carte(s) mal lisible(s) — ${pbs.slice(0, 3).join(" ; ")}`);
}

// Nombre d'offres par boutique dans le catalogue en ligne : une petite boutique (Handball Store,
// Direct Volley…) peut légitimement avoir moins de 8 offres ; on attend alors toutes ses offres.
const PAR_BOUTIQUE = new Map();
const attenduesPour = (alt) => {
  const cle = alt.toLowerCase().replace(/[^a-z0-9]/g, "");
  let n = 0;
  for (const [m, c] of PAR_BOUTIQUE) if (m.toLowerCase().replace(/[^a-z0-9]/g, "").includes(cle)) n += c;
  return n ? Math.min(8, n) : 8;
};

async function controlerCatalogue() {
  const r = await fetch(`${SITE}/deals.json`, { headers: { "Cache-Control": "no-cache" } });
  if (!r.ok) return anomalie(`catalogue /deals.json : HTTP ${r.status}`);
  const deals = await r.json();
  const n = Array.isArray(deals) ? deals.length : 0;
  if (n < 3000) anomalie(`catalogue trop petit : ${n} offres en ligne`);
  const recent = Math.max(...deals.map((d) => Date.parse(d.detected_at || "") || 0));
  const heures = (Date.now() - recent) / 3.6e6;
  if (heures > 36) anomalie(`catalogue pas mis à jour depuis ${Math.round(heures)} h (dernière offre détectée le ${new Date(recent).toISOString().slice(0, 16)})`);
  const boutiques = new Set(deals.map((d) => d.merchant));
  for (const d of deals) PAR_BOUTIQUE.set(d.merchant, (PAR_BOUTIQUE.get(d.merchant) || 0) + 1);
  note(`Catalogue en ligne : ${n} offres, ${boutiques.size} boutiques, mis à jour il y a ${Math.round(heures)} h`);
}

async function controlerAccueil(browser, appareil, nom) {
  const page = await nouvellePage(browser, appareil, nom);
  const rep = await page.goto(`${SITE}/`, { waitUntil: "domcontentloaded", timeout: 60000 });
  if (!rep || rep.status() !== 200) anomalie(`[${nom}] accueil : HTTP ${rep?.status()}`);
  await attendre(4000);
  await fermerFenetres(page);
  const titre = await page.title();
  if (!/GOLDEALS/i.test(titre)) anomalie(`[${nom}] titre de l'accueil inattendu : ${titre}`);
  const logos = await page.evaluate(() => [...document.querySelectorAll("header button[aria-pressed] img")].map((i) => ({ alt: i.alt, ok: i.complete && i.naturalWidth > 0 })));
  if (logos.length < 10) anomalie(`[${nom}] barre partenaires : seulement ${logos.length} logos`);
  const casses = logos.filter((l) => !l.ok).map((l) => l.alt);
  if (casses.length) anomalie(`[${nom}] logos partenaires non affichés : ${casses.join(", ")}`);
  const offres = await cartesVisibles(page);
  if (offres.cartes < 8) anomalie(`[${nom}] accueil : seulement ${offres.cartes} offres affichées`);
  await lisibilite(page, nom, "accueil");
  await capture(page, `${nom}-accueil`);
  note(`[${nom}] accueil : ${logos.length} logos partenaires, ${offres.cartes} offres (${offres.chargees} images chargées)`);
  await page.context().close();
  return logos.map((l) => l.alt);
}

async function controlerBoutiques(browser, appareil, nom, partenaires) {
  const page = await nouvellePage(browser, appareil, nom);
  const lignes = [];
  for (const alt of partenaires) {
    await page.goto(`${SITE}/`, { waitUntil: "domcontentloaded", timeout: 60000 });
    await attendre(3000);
    await fermerFenetres(page);
    const bouton = page.locator(`header button[aria-pressed]:has(img[alt="${alt}"])`).first();
    if (!(await bouton.count())) { anomalie(`[${nom}] ${alt} : logo introuvable dans la barre`); continue; }
    await bouton.scrollIntoViewIfNeeded().catch(() => {});
    await bouton.click({ timeout: 5000 }).catch((e) => anomalie(`[${nom}] ${alt} : clic impossible (${String(e.message).slice(0, 80)})`));
    await attendre(2000);
    const chemin = new URL(page.url()).pathname;
    const r = await cartesVisibles(page);
    const autres = r.marchands.filter((m) => !m.toLowerCase().replace(/[^a-z0-9]/g, "").includes(alt.toLowerCase().replace(/[^a-z0-9]/g, "")));
    if (chemin !== "/category/all") anomalie(`[${nom}] ${alt} : le clic ne mène pas à la liste des offres (${chemin})`);
    const attendues = attenduesPour(alt);
    if (r.cartes < attendues) { anomalie(`[${nom}] ${alt} : seulement ${r.cartes} offres affichées (${attendues} attendues)`); await capture(page, `${nom}-boutique-${alt}`); }
    else if (r.chargees < Math.min(attendues, r.cartes) * 0.5) { anomalie(`[${nom}] ${alt} : images non affichées (${r.chargees}/${r.cartes})`); await capture(page, `${nom}-boutique-${alt}`); }
    if (autres.length) anomalie(`[${nom}] ${alt} : offres d'autres boutiques dans le filtre (${autres.slice(0, 3).join(", ")})`);
    await lisibilite(page, nom, `boutique ${alt}`);
    lignes.push(`${alt} ${r.cartes}`);
  }
  note(`[${nom}] boutiques : ${lignes.join(", ")}`);
  await page.context().close();
}

async function controlerCategories(browser, appareil, nom) {
  const page = await nouvellePage(browser, appareil, nom);
  const lignes = [];
  for (const cat of ["sneakers", "vestes", "hoodies", "pantalons", "t-shirts"]) {
    await page.goto(`${SITE}/category/${cat}`, { waitUntil: "domcontentloaded", timeout: 60000 });
    await attendre(3000);
    await fermerFenetres(page);
    const r = await cartesVisibles(page);
    if (r.cartes < 12) { anomalie(`[${nom}] catégorie ${cat} : seulement ${r.cartes} offres sur la page`); await capture(page, `${nom}-categorie-${cat}`); }
    await lisibilite(page, nom, `catégorie ${cat}`);
    lignes.push(`${cat} ${r.cartes}`);
  }
  note(`[${nom}] catégories : ${lignes.join(", ")}`);
  await page.context().close();
}

async function controlerFicheOffre(browser, appareil, nom) {
  const page = await nouvellePage(browser, appareil, nom);
  await page.goto(`${SITE}/category/sneakers`, { waitUntil: "domcontentloaded", timeout: 60000 });
  await attendre(3500);
  await fermerFenetres(page);
  const lien = await page.evaluate(() => document.querySelector('[data-marchand] a[href^="/deal/"]')?.getAttribute("href"));
  if (!lien) { await page.context().close(); return anomalie(`[${nom}] aucune fiche offre trouvée depuis la catégorie sneakers`); }
  await page.goto(`${SITE}${lien}`, { waitUntil: "domcontentloaded", timeout: 60000 });
  await attendre(3500);
  const fiche = await page.evaluate(() => {
    const cta = [...document.querySelectorAll('a[target="_blank"]')].find((a) => /awin1\.com|tradeinn|rkn3\.net|jf79\.net/.test(a.href));
    return {
      titre: document.querySelector("h1")?.innerText || "",
      prix: /\d+,\d\d\s?€/.test(document.body.innerText),
      lien: cta ? cta.href : "",
      rel: cta ? cta.rel : "",
    };
  });
  if (!fiche.titre) anomalie(`[${nom}] fiche ${lien} : pas de titre`);
  if (!fiche.prix) anomalie(`[${nom}] fiche ${lien} : prix absent`);
  if (!fiche.lien) anomalie(`[${nom}] fiche ${lien} : pas de lien vers la boutique`);
  else {
    if (/awin1\.com/.test(fiche.lien) && !/[?&](a|awinaffid)=2806680/.test(fiche.lien)) anomalie(`[${nom}] fiche ${lien} : lien Awin sans l'identifiant éditeur 2806680`);
    if (!/sponsored/.test(fiche.rel)) anomalie(`[${nom}] fiche ${lien} : lien boutique sans rel="sponsored"`);
  }
  await capture(page, `${nom}-fiche`);
  note(`[${nom}] fiche offre : « ${fiche.titre.slice(0, 50)} », lien ${new URL(fiche.lien || SITE).host}`);
  await page.context().close();
}

// Sur téléphone, l'en-tête doit rester caché pendant toute une descente (il réapparaissait
// tout seul, et la barre de filtres « traînait »).
async function controlerDefilement(browser, appareil, nom) {
  const page = await nouvellePage(browser, appareil, nom);
  await page.goto(`${SITE}/category/sneakers`, { waitUntil: "domcontentloaded", timeout: 60000 });
  await attendre(3500);
  await fermerFenetres(page);
  const etats = [];
  for (let i = 0; i < 16; i++) {
    await page.mouse.wheel(0, 120);
    await attendre(150);
    etats.push(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--haut-entete").trim()));
  }
  const premierCache = etats.findIndex((v) => v === "0px");
  const reapparu = premierCache >= 0 && etats.slice(premierCache).some((v) => v !== "0px");
  if (reapparu) anomalie(`[${nom}] l'en-tête réapparaît pendant la descente (${etats.join(" ")})`);
  note(`[${nom}] défilement : en-tête ${premierCache >= 0 ? "caché pendant la descente" : "jamais caché"}${reapparu ? " puis réapparu" : ""}`);
  await page.context().close();
}

const browser = await chromium.launch();
const mobile = devices["iPhone 13"];
const ordinateur = { viewport: { width: 1440, height: 900 } };
try {
  await controlerCatalogue();
  const partenaires = await controlerAccueil(browser, mobile, "mobile");
  await controlerAccueil(browser, ordinateur, "ordinateur");
  await controlerBoutiques(browser, mobile, "mobile", partenaires);
  await controlerCategories(browser, mobile, "mobile");
  await controlerCategories(browser, ordinateur, "ordinateur");
  await controlerFicheOffre(browser, mobile, "mobile");
  await controlerDefilement(browser, mobile, "mobile");
} catch (e) {
  anomalie(`contrôle interrompu : ${String(e.message || e).slice(0, 200)}`);
} finally {
  await browser.close();
}

const resume = [
  `## Contrôle du site en ligne — ${anomalies.length ? `❌ ${anomalies.length} anomalie(s)` : "✅ tout est bon"}`,
  "",
  ...(anomalies.length ? ["### Anomalies", ...anomalies.map((a) => `- ${a}`), ""] : []),
  "### Relevés",
  ...notes.map((n) => `- ${n}`),
].join("\n");
fs.writeFileSync(`${DOSSIER}/resume.md`, resume);
if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, resume + "\n");
console.log(resume);
process.exit(anomalies.length ? 1 : 0);
