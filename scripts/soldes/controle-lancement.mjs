#!/usr/bin/env node
/**
 * Contrôle de lancement et de suivi de la campagne « C'est parti pour les soldes ! » (soldes d'hiver 2027).
 *
 * Une seule commande, sans rien publier, sans publicité, sans dépense et sans clic sur un lien d'affiliation :
 *   node scripts/soldes/controle-lancement.mjs [--catalogue=public/deals.json] [--sortie=controle-lancement] [--site=https://www.goldealsclub.com]
 *
 * Pour chacune des offres de la pub (public/campagne/pub-soldes.json, offre vedette + 3 offres depuis le 02/01) :
 *   présence au catalogue du jour, prix, ancien prix, remise, tailles, photo, lien d'affiliation (lu, jamais suivi),
 *   page produit du marchand (ouverte directement, sans passer par l'affiliation), écart avec ce que dit la vidéo.
 * Puis : chiffres du catalogue (calculés avec le code du site), « jusqu'à −X % » justifié par une offre réelle,
 *   rubrique « Vus dans notre pub » et liens des 3 publicités (Instagram, Facebook, TikTok) sur le site public.
 *
 * Niveaux : 🟢 conforme · 🟠 à surveiller ou non vérifiable (jamais compté comme réussi) · 🔴 bloquant.
 * Rapport : <sortie>/rapport.md et rapport.json (et résumé de la tâche GitHub si GITHUB_STEP_SUMMARY existe).
 */
import fs from "fs";
import path from "path";
import { fileURLToPath, pathToFileURL } from "url";
import { checkLiveOffer } from "../../remotion/scripts/lib/live-offer.mjs";
import { controleSite } from "./controle-site.mjs";
import { trouverOffrePub } from "../../src/lib/pub-correspondance.js";

const ici = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(ici, "../..");
const arg = (n, d) => (process.argv.find((a) => a.startsWith(`--${n}=`)) || "").split("=").slice(1).join("=") || d;
const CATALOGUE = path.resolve(repo, arg("catalogue", "public/deals.json"));
const SORTIE = path.resolve(repo, arg("sortie", "controle-lancement"));
const SITE = arg("site", "https://www.goldealsclub.com").replace(/\/$/, "");
const HORS_LIGNE = process.argv.includes("--hors-ligne"); // pas d'accès réseau : pages marchandes et site public marqués « non vérifiés »

const config = JSON.parse(fs.readFileSync(path.join(repo, "public/campagne/pub-soldes.json"), "utf8"));
const brut = JSON.parse(fs.readFileSync(CATALOGUE, "utf8"));
const lignes = [];
const ajouter = (niveau, sujet, detail, donnees = {}) => lignes.push({ niveau, sujet, detail, ...donnees });
const pire = (...n) => (n.includes("🔴") ? "🔴" : n.includes("🟠") ? "🟠" : "🟢");

// ---------- catalogue tel que le site l'affiche (même code que le site) ----------
async function catalogueSite() {
  const { build } = await import("esbuild");
  const sortie = path.join(repo, `zz-controle-${process.pid}.mjs`);
  await build({
    stdin: { contents: `export { normalizeDeals } from "@/lib/data"; export { SELECTIONS } from "@/lib/selections.js";`, resolveDir: repo, loader: "ts" },
    bundle: true, platform: "node", format: "esm", outfile: sortie, logLevel: "error",
    alias: { "@": path.join(repo, "src") }, loader: { ".jpg": "empty", ".png": "empty", ".svg": "empty", ".webp": "empty" }, define: { "import.meta.env": "{}" },
  });
  try { return await import(pathToFileURL(sortie).href); } finally { fs.rmSync(sortie, { force: true }); }
}

// ---------- lien d'affiliation : lu et décodé, jamais suivi ----------
function lireLien(url) {
  try {
    const u = new URL(url);
    const q = u.searchParams;
    if (/awin1?\.com$/.test(u.hostname.replace(/^www\./, ""))) {
      const ok = (q.get("p") && q.get("a") && q.get("m")) || (q.get("awinmid") && q.get("awinaffid"));
      return { regie: "Awin", ok: !!ok, editeur: q.get("a") || q.get("awinaffid"), destination: q.get("ued") || null, detail: ok ? `Awin, éditeur ${q.get("a") || q.get("awinaffid")}, annonceur ${q.get("m") || q.get("awinmid")}` : "paramètres Awin incomplets" };
    }
    if (q.get("si") && q.get("wi") && q.get("dl") !== null) {
      // liens Daisycon (domaines de suivi variés) : si = annonceur, wi = notre site, dl = page de destination
      const dl = q.get("dl") || "";
      let dest = null;
      const interne = dl.includes("?") ? new URLSearchParams(dl.split("?").slice(1).join("?")) : null;
      if (interne?.get("murl")) dest = interne.get("murl");
      else if (interne?.get("url")) dest = interne.get("url");
      else if (/^[a-z]+\/fr\//.test(dl)) dest = `https://www.tradeinn.com/${dl}`;
      return { regie: "Daisycon", ok: !!q.get("si") && q.get("wi") === "460459", editeur: q.get("wi"), destination: dest, detail: `Daisycon, annonceur ${q.get("si")}, site ${q.get("wi")}` };
    }
    return { regie: u.hostname, ok: false, destination: null, detail: `lien direct (${u.hostname}) : aucune commission` };
  } catch {
    return { regie: "?", ok: false, destination: null, detail: "lien illisible" };
  }
}

const TAILLES_VETEMENT = ["S", "M", "L", "XL"];
const normTaille = (t) => String(t).toUpperCase().replace(/^2XL$/, "XXL").replace(/^3XL$/, "XXXL").trim();

async function main() {
  fs.mkdirSync(SORTIE, { recursive: true });
  // --simuler=2027-01-06T08:10:00+01:00 : répétition générale (heure simulée dans le contrôle et dans son navigateur seulement)
  const simule = arg("simuler", "");
  const maintenant = simule ? new Date(simule) : new Date();
  // 7 h 30 : avant l'ouverture (prix d'avant soldes possibles) ; 8 h 10 et après : prix soldés, vitrine et liens des pubs actifs
  const ouverte = maintenant.getTime() >= Date.parse(config.debut);
  const moment = ouverte ? "après l'ouverture des soldes" : "avant l'ouverture des soldes";
  const { normalizeDeals, SELECTIONS } = await catalogueSite();
  const site = normalizeDeals(brut);
  const parId = new Map(site.map((d) => [d.id, d]));
  // Même correspondance que le site et le tableau de bord (src/lib/pub-correspondance.js).
  const trouver = (o) => trouverOffrePub(o, site, parId);

  // ---------- 1. les offres de la pub ----------
  const offres = [];
  for (const [i, o] of config.offres.entries()) {
    const nom = `${i === 0 ? "Offre vedette" : `Offre ${i + 1}`} · ${o.marque} ${o.nom} (${o.boutique})`;
    const d = trouver(o);
    const r = { nom, id: o.id, video: { prix: o.prix, ancien: o.ancien, voix: o.video?.voix || "" }, controles: [] };
    const c = (niveau, quoi, detail) => r.controles.push({ niveau, quoi, detail });
    if (!d) {
      c("🔴", "catalogue", "absente du catalogue du jour : la carte du site passe en « offre épuisée » avec des alternatives");
    } else {
      r.catalogue = { id: d.id, prix: +d.sale_price, ancien: +d.original_price, remise: +d.discount_percent, tailles: d.sizes || [] };
      c("🟢", "catalogue", `présente (${d.id})`);
      const prix = +d.sale_price, ancien = +d.original_price;
      const remise = ancien > prix ? Math.round((1 - prix / ancien) * 100) : 0;
      // ce que dit la vidéo (voix et écran)
      const p = o.promesse || {};
      if (p.prixMax && prix >= p.prixMax) c("🔴", "promesse de la vidéo", `${prix.toFixed(2)} € : la voix annonce « moins de ${p.prixMax} € »`);
      else if (p.prixExact && Math.abs(prix - p.prixExact) > 0.005) c(prix < p.prixExact ? "🟠" : "🔴", "promesse de la vidéo", `${prix.toFixed(2)} € au lieu de ${p.prixExact} € annoncés${prix < p.prixExact ? " (moins cher : pas trompeur, vidéo à mettre à jour)" : ""}`);
      else if (p.remiseMin && remise < p.remiseMin) c("🔴", "promesse de la vidéo", `−${remise} % : la voix annonce −${p.remiseMin} %`);
      else c("🟢", "promesse de la vidéo", o.video?.voix ? `« ${o.video.voix} » reste vraie` : "aucune promesse chiffrée");
      if (Math.abs(prix - o.prix) > 0.005) c(prix < o.prix || !ouverte ? "🟠" : "🔴", "prix affiché dans la vidéo", `${o.prix} € dans la vidéo, ${prix.toFixed(2)} € aujourd'hui${prix < o.prix ? " (baisse : le site affiche le nouveau prix)" : " (hausse : vidéo à corriger)"}`);
      else c("🟢", "prix affiché dans la vidéo", `${prix.toFixed(2)} € comme dans la vidéo`);
      if (o.video?.sansAncien) c(ancien > prix ? "🟢" : "🟠", "réduction", `la vidéo montre le prix seul, sans prix barré ni pourcentage (02/01) ; flux : ${ancien > prix ? `${ancien.toFixed(2)} € → ${prix.toFixed(2)} € (−${remise} %)` : "plus de prix barré"}`);
      else if (!(ancien > prix)) c("🔴", "réduction", "plus de prix barré : ce n'est plus une promotion");
      else if (Math.abs(ancien - o.ancien) > 0.005) c("🟠", "ancien prix", `${o.ancien} € dans la vidéo, ${ancien.toFixed(2)} € aujourd'hui (−${remise} %)`);
      else c("🟢", "réduction", `−${remise} % (${ancien.toFixed(2)} € → ${prix.toFixed(2)} €)`);
      // tailles (flux du marchand, mis à jour chaque nuit)
      const tailles = (d.sizes || []).map(normTaille);
      const vetement = ["vestes", "hoodies", "t-shirts", "pantalons", "sweats"].includes(d.category) || tailles.some((t) => TAILLES_VETEMENT.includes(t));
      if (vetement) {
        const manque = TAILLES_VETEMENT.filter((t) => !tailles.includes(t));
        // 02/01 : la vidéo n'annonce aucune taille (choix de Goldy) ; seul un article sans aucune taille à ce prix bloque la diffusion
        if (!o.video?.tailles) c(tailles.length ? "🟢" : "🔴", "tailles au prix de l'offre", `${tailles.join(", ") || "aucune"} — la vidéo n'annonce aucune taille (flux de la nuit ; la page du marchand peut différer)`);
        else c(manque.length === 0 ? "🟢" : manque.length <= 1 ? "🟠" : "🔴", "tailles S/M/L/XL", `${tailles.join(", ") || "aucune"}${manque.length ? ` — manque ${manque.join(", ")}` : ""} (flux de la nuit ; la page du marchand peut différer)`);
      } else {
        const min = i === 0 ? 8 : 4;
        c(tailles.length >= min ? "🟢" : tailles.length >= Math.ceil(min / 2) ? "🟠" : "🔴", "pointures", `${tailles.length} pointure(s) : ${tailles.join(", ") || "aucune"} (minimum ${min}${i === 0 ? " pour l'offre vedette" : ""}, flux de la nuit ; la page du marchand peut différer)`);
      }
      // photo de la rubrique
      const photo = path.join(repo, "public", o.image.replace(/^\//, ""));
      c(fs.existsSync(photo) ? "🟢" : "🔴", "photo", fs.existsSync(photo) ? o.image : `fichier manquant ${o.image}`);
      // lien d'affiliation (lu seulement)
      const lien = lireLien(d.affiliate_url || d.product_url);
      r.lien = lien;
      c(lien.ok ? "🟢" : "🔴", "lien d'affiliation", `${lien.detail} — lu, jamais suivi (aucun clic simulé)`);
      // page produit du marchand, ouverte directement
      const page = d.product_url && !/awin1|metaffiliation|\/c\/\?si=/.test(d.product_url) ? d.product_url : lien.destination;
      if (!page) c("🟠", "page du marchand", "adresse de la page produit introuvable dans le lien : non vérifiée");
      else if (HORS_LIGNE) c("🟠", "page du marchand", "non vérifiée (contrôle lancé sans accès réseau)");
      else {
        const v = await checkLiveOffer({ productUrl: page, salePrice: prix });
        r.page = { url: page, ...v };
        const niv = v.status === "ok" ? "🟢" : v.status === "introuvable" || v.status === "epuise" ? "🔴" : "🟠";
        c(niv, "page du marchand", `${v.status === "non-verifiable" ? "non vérifiée : " : ""}${v.detail}`);
      }
    }
    r.niveau = pire(...r.controles.map((x) => x.niveau));
    offres.push(r);
  }

  // ---------- 2. chiffres du catalogue ----------
  const boutique = (m) => String(m).replace(/\s+(EU|FR|France|DE|UK)$/i, "").replace(/\s*\(.*\)$/, "").trim().toLowerCase();
  const coherente = (d) => { const s = +d.sale_price, o = +d.original_price, r = +d.discount_percent; return s >= 10 && o > s && r > 0 && r < 70 && Math.abs((1 - s / o) * 100 - r) <= 2; };
  const soldes = site.filter(SELECTIONS.find((s) => s.chemin === "/soldes").filtre);
  const chiffres = {
    catalogueBrut: brut.length, offresSite: site.length, boutiques: new Set(site.map((d) => boutique(d.merchant))).size,
    pageSoldes: soldes.length, boutiquesPageSoldes: new Set(soldes.map((d) => boutique(d.merchant))).size,
    remiseMaxCoherente: site.reduce((m, d) => (coherente(d) ? Math.max(m, Math.floor(d.discount_percent)) : m), 0),
  };
  const promesses = config.promessesChiffrees || {};
  if (promesses.offresMin) {
    const n = chiffres.offresSite, s = chiffres.pageSoldes, seuil = promesses.offresMin;
    const niv = n < seuil ? "🔴" : s < seuil || n < seuil * 1.05 ? "🟠" : "🟢";
    ajouter(niv, "chiffre « plus de " + seuil.toLocaleString("fr-FR") + " promos »",
      `${n.toLocaleString("fr-FR")} promos sur le site ; la page /soldes (réductions de −20 % et plus) en affiche ${s.toLocaleString("fr-FR")}${s < seuil ? " : sous le seuil annoncé, écart visible pour un visiteur de la pub" : ""}`);
  } else {
    ajouter("🟢", "chiffres du catalogue", `${chiffres.offresSite.toLocaleString("fr-FR")} offres sur le site · ${chiffres.pageSoldes.toLocaleString("fr-FR")} sur /soldes · ${chiffres.boutiques} boutiques`);
  }
  const preuve = promesses.preuveRemise;
  if (preuve) {
    const d = parId.get(preuve.id);
    if (!d) ajouter("🔴", `preuve du « jusqu'à −${promesses.remiseMax} % »`, `${preuve.nom} (${preuve.boutique}) absente du catalogue du jour`);
    else {
      const r = Math.round((1 - d.sale_price / d.original_price) * 100);
      const page = HORS_LIGNE || !d.product_url ? null : await checkLiveOffer({ productUrl: d.product_url, salePrice: +d.sale_price });
      const niv = r < promesses.remiseMax ? "🔴" : page && page.status === "ok" ? "🟢" : "🟠";
      ajouter(niv, `preuve du « jusqu'à −${promesses.remiseMax} % »`, `${preuve.nom} chez ${preuve.boutique} : ${(+d.sale_price).toFixed(2)} € au lieu de ${(+d.original_price).toFixed(2)} € (−${r} %) · ${(d.sizes || []).length} taille(s) au flux · fiche : ${page ? page.detail : "non vérifiée"}`);
    }
  }
  if (promesses.remiseMax) {
    const preuve = site.filter((d) => coherente(d) && Math.floor(d.discount_percent) >= promesses.remiseMax).sort((a, b) => b.discount_percent - a.discount_percent);
    ajouter(preuve.length ? "🟢" : "🔴", `« jusqu'à −${promesses.remiseMax} % »`, preuve.length
      ? `justifié aujourd'hui par ${preuve.length} offre(s), ex. ${preuve[0].title} chez ${boutique(preuve[0].merchant)} (${(+preuve[0].sale_price).toFixed(2)} € au lieu de ${(+preuve[0].original_price).toFixed(2)} €)`
      : `aucune offre disponible à −${promesses.remiseMax} % ou plus aujourd'hui : mention à retirer ou à corriger`);
  }
  // fraîcheur du catalogue
  const maj = (() => { try { return JSON.parse(fs.readFileSync(path.join(repo, "public/stats.json"), "utf8")).maj; } catch { return null; } })();
  if (maj) {
    const h = (maintenant - new Date(maj.replace(/\+00:00$/, "Z"))) / 3600000;
    ajouter(h <= 30 ? "🟢" : h <= 48 ? "🟠" : "🔴", "catalogue du jour", `mis à jour le ${maj} (il y a ${Math.round(h)} h)`);
  }

  // ---------- 3. rubrique « Vus dans notre pub » ----------
  const debut = Date.parse(config.debut);
  const trouves = offres.filter((o) => o.catalogue).length;
  ajouter(trouves === config.offres.length ? "🟢" : trouves >= 3 ? "🟠" : "🔴", "rubrique « Vus dans notre pub »",
    `${trouves}/${config.offres.length} offres retrouvées dans le catalogue ; affichage à partir du ${new Date(debut).toLocaleString("fr-FR", { timeZone: "Europe/Paris" })} (heure de Paris)`);

  // ---------- 4. liens des 3 publicités sur le site public ----------
  const sources = ["pub_instagram", "pub_facebook", "pub_tiktok"];
  for (const s of sources) {
    const url = `${SITE}/soldes?utm_source=${s}&utm_medium=paid_social&utm_campaign=${config.campagne}&utm_content=c_est_parti`;
    if (HORS_LIGNE) { ajouter("🟠", `lien de la pub ${s.replace("pub_", "")}`, "non vérifié (sans accès réseau)"); continue; }
    try {
      const r = await fetch(url, { redirect: "follow", headers: { "User-Agent": "GoldealsControle/1.0 (+controle-lancement)" }, signal: AbortSignal.timeout(20000) });
      const html = await r.text();
      const ok = r.ok && /<div id="root"|<script[^>]+type="module"/.test(html);
      ajouter(ok ? "🟢" : "🔴", `lien de la pub ${s.replace("pub_", "")}`, `${url} → HTTP ${r.status}${ok ? ", page /soldes servie (la rubrique s'affiche côté navigateur à partir du lancement)" : ""}`);
    } catch (e) {
      ajouter("🟠", `lien de la pub ${s.replace("pub_", "")}`, `site injoignable depuis le contrôle (${e.cause?.code || e.name}) : non vérifié`);
    }
  }
  if (!HORS_LIGNE && !process.argv.includes("--sans-navigateur")) {
    const liens = sources.map((s) => [s, `${SITE}/soldes?utm_source=${s}&utm_medium=paid_social&utm_campaign=${config.campagne}&utm_content=c_est_parti`]);
    for (const l of await controleSite({ site: SITE, liens, sortie: SORTIE, ouverte, titre: config.titre, simule: simule ? maintenant : null })) ajouter(l.niveau, l.sujet, l.detail);
  }
  if (!HORS_LIGNE) {
    try {
      const r = await fetch(`${SITE}/campagne/pub-soldes.json`, { signal: AbortSignal.timeout(20000) });
      const enLigne = r.ok ? await r.json() : null;
      const meme = enLigne && JSON.stringify(enLigne.offres.map((o) => o.id)) === JSON.stringify(config.offres.map((o) => o.id));
      ajouter(meme ? "🟢" : "🟠", "configuration en ligne", r.ok ? (meme ? "identique à la configuration contrôlée" : "différente de la configuration contrôlée (mise en production en attente ?)") : `HTTP ${r.status}`);
    } catch (e) {
      ajouter("🟠", "configuration en ligne", `non vérifiée (${e.cause?.code || e.name})`);
    }
  }

  // ---------- rapport ----------
  const global = pire(...offres.map((o) => o.niveau), ...lignes.map((l) => l.niveau));
  const quand = maintenant.toLocaleString("fr-FR", { timeZone: "Europe/Paris" });
  let md = `# Contrôle de la campagne ${config.campagne} — ${quand} (heure de Paris), ${moment}${simule ? " — RÉPÉTITION (heure simulée)" : ""}\n\n`;
  md += `**Bilan : ${global} ${global === "🟢" ? "VERT — tous les contrôles essentiels sont validés" : global === "🟠" ? "ORANGE — une anomalie nécessite une vérification" : "ROUGE — une anomalie importante compromet la diffusion publicitaire"}** · aucune publicité lancée, aucune dépense, aucun clic d'affiliation.\n\n`;
  md += `Offres contrôlées : ${config.offres.map((o) => `${o.marque} ${o.nom} (${o.boutique})`).join(" · ")}.\n\n`;
  md += `## Les ${config.offres.length} offres de la pub\n\n`;
  for (const o of offres) {
    md += `### ${o.niveau} ${o.nom}\n\n| | Contrôle | Résultat |\n|---|---|---|\n`;
    for (const x of o.controles) md += `| ${x.niveau} | ${x.quoi} | ${x.detail.replace(/\|/g, "/")} |\n`;
    md += `\n`;
  }
  md += `## Catalogue, rubrique et liens des pubs\n\n| | Contrôle | Résultat |\n|---|---|---|\n`;
  for (const l of lignes) md += `| ${l.niveau} | ${l.sujet} | ${l.detail.replace(/\|/g, "/")} |\n`;
  md += `\nChiffres : ${chiffres.catalogueBrut.toLocaleString("fr-FR")} offres dans le flux brut · ${chiffres.offresSite.toLocaleString("fr-FR")} sur le site · ${chiffres.pageSoldes.toLocaleString("fr-FR")} sur /soldes · ${chiffres.boutiques} boutiques · remise maximale cohérente −${chiffres.remiseMaxCoherente} %.\n`;
  md += `\n🟠 = à surveiller **ou non vérifié** (une page marchande qui refuse les robots n'est jamais comptée comme réussie).\n`;
  fs.writeFileSync(path.join(SORTIE, "rapport.md"), md);
  fs.writeFileSync(path.join(SORTIE, "rapport.json"), JSON.stringify({ fait: maintenant.toISOString(), global, offres, lignes, chiffres }, null, 1));
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, md);
  console.log(md);
}

main().catch((e) => { console.error(e); process.exit(1); });
