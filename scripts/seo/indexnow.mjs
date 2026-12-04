#!/usr/bin/env node
/**
 * Prévient Bing (et les moteurs partenaires d'IndexNow : Yandex, Seznam, Naver…)
 * des pages nouvelles ou modifiées du site, pour qu'ils viennent les lire tout de suite.
 *
 * La clé IndexNow est publique par conception : le fichier public/<clé>.txt prouve
 * que le site nous appartient. Ce n'est pas un secret.
 *
 * Usage :
 *   node scripts/seo/indexnow.mjs            → pages du jour (accueil, catégories, marques, nouvelles offres)
 *   node scripts/seo/indexnow.mjs --tout     → toutes les adresses du plan du site
 *   node scripts/seo/indexnow.mjs --essai    → affiche ce qui serait envoyé, sans rien envoyer
 *
 * Attend d'abord que le catalogue du dépôt soit en ligne (seo-pages.json du site).
 * Ne fait jamais échouer le workflow : prévient seulement (::warning).
 */
import fs from "fs";
import crypto from "crypto";
import { execSync } from "child_process";

const SITE = "https://www.goldealsclub.com";
const HOST = new URL(SITE).host;
const KEY = "7e5738b9d959eb7f5879f1e691d3c044";
const args = process.argv.slice(2);
const ALL = args.includes("--tout");
const DRY = args.includes("--essai");
const WAIT_MIN = Number(process.env.INDEXNOW_WAIT_MIN || 30);

const warn = (msg) => console.log(`::warning title=IndexNow::${msg}`);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const summary = (md) => process.env.GITHUB_STEP_SUMMARY && fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, md + "\n");

async function getJson(url) {
  const r = await fetch(`${url}${url.includes("?") ? "&" : "?"}t=${Date.now()}`, { headers: { "cache-control": "no-cache" } });
  if (!r.ok) throw new Error(`${url} → HTTP ${r.status}`);
  return r.json();
}

async function waitForLiveCatalogue(expected) {
  const until = Date.now() + WAIT_MIN * 60_000;
  for (;;) {
    try {
      const live = await getJson(`${SITE}/seo-pages.json`);
      if (live.catalogue === expected) return live;
      console.log(`… catalogue en ligne pas encore à jour (${String(live.catalogue).slice(0, 8)} ≠ ${expected.slice(0, 8)})`);
    } catch (e) {
      console.log(`… ${e.message}`);
    }
    if (Date.now() > until) return null;
    await sleep(30_000);
  }
}

function previousDealIds() {
  try {
    const commits = execSync("git log -2 --format=%H -- public/deals.json", { encoding: "utf8" }).trim().split("\n");
    if (commits.length < 2) return null;
    const old = JSON.parse(execSync(`git show ${commits[1]}:public/deals.json`, { encoding: "utf8", maxBuffer: 256 * 1024 * 1024 }));
    return new Set(old.map((d) => d.id));
  } catch (e) {
    warn(`catalogue précédent illisible (${e.message}) : envoi de toutes les pages pré-générées.`);
    return null;
  }
}

async function sitemapUrls() {
  const r = await fetch(`${SITE}/sitemap.xml?t=${Date.now()}`);
  if (!r.ok) throw new Error(`sitemap.xml → HTTP ${r.status}`);
  const xml = await r.text();
  return [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].replace(/&amp;/g, "&"));
}

async function main() {
  // La clé doit être en ligne, sinon IndexNow refuse tout.
  const keyCheck = await fetch(`${SITE}/${KEY}.txt?t=${Date.now()}`).then((r) => (r.ok ? r.text() : "")).catch(() => "");
  if (keyCheck.trim() !== KEY) {
    warn(`la clé ${SITE}/${KEY}.txt n'est pas en ligne : rien n'est envoyé.`);
    return;
  }

  const raw = fs.readFileSync("public/deals.json");
  const expected = crypto.createHash("sha1").update(raw).digest("hex");
  const live = await waitForLiveCatalogue(expected);
  if (!live) {
    warn(`le catalogue du jour n'est pas en ligne après ${WAIT_MIN} min : rien n'est envoyé.`);
    return;
  }

  let urls;
  if (ALL) {
    urls = await sitemapUrls();
  } else {
    const before = previousDealIds();
    const fixed = live.urls.filter((u) => !u.startsWith("/deal/")).map((u) => SITE + u);
    let fresh = [];
    if (before) {
      const deals = JSON.parse(raw);
      fresh = deals
        .filter((d) => d.id && Number(d.sale_price) > 0 && !before.has(d.id))
        .map((d) => `${SITE}/deal/${encodeURIComponent(d.id)}`);
    } else {
      fresh = live.urls.filter((u) => u.startsWith("/deal/")).map((u) => SITE + u);
    }
    urls = [...new Set([...fixed, ...fresh])];
  }
  urls = urls.filter((u) => u.startsWith(SITE + "/")).slice(0, 10_000);

  console.log(`${urls.length} adresses à signaler${DRY ? " (essai : rien n'est envoyé)" : ""}.`);
  console.log(urls.slice(0, 15).join("\n"));
  if (DRY || urls.length === 0) return;

  const body = { host: HOST, key: KEY, keyLocation: `${SITE}/${KEY}.txt`, urlList: urls };
  const r = await fetch("https://api.indexnow.org/IndexNow", {
    method: "POST",
    headers: { "content-type": "application/json; charset=utf-8" },
    body: JSON.stringify(body),
  });
  const text = await r.text().catch(() => "");
  if (r.status === 200 || r.status === 202) {
    console.log(`✅ IndexNow : ${urls.length} adresses signalées (HTTP ${r.status}).`);
    summary(`### IndexNow\n${urls.length} adresses signalées à Bing et aux moteurs partenaires (HTTP ${r.status}).`);
  } else {
    warn(`refus IndexNow HTTP ${r.status} ${text.slice(0, 300)}`);
  }
}

main().catch((e) => warn(e.message));
