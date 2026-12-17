#!/usr/bin/env node
/**
 * Épingles Pinterest de la sélection du jour (17/12/2026), via Zernio : une épingle par
 * article, avec la photo du carrousel (4:5) et un lien cliquable vers sa fiche sur
 * goldealsclub.com. Une épingle continue d'apporter des visites pendant des mois : quand
 * l'offre est terminée, la fiche propose les promos du moment dans la même catégorie.
 *
 * Images : <video>.carrousel-1..5.jpg écrites par generate-variant.mjs (VIDEO_CARROUSEL=1).
 * Un tableau Pinterest par thème (créé au besoin). Les épingles sont étalées d'une heure
 * chacune pour ne pas arriver d'un bloc.
 *
 * Secrets : ZERNIO_API_KEY ; ZERNIO_PINTEREST_ACCOUNT_ID (facultatif, sinon le compte
 * Pinterest connecté dans Zernio). Sans compte Pinterest relié : rien n'est fait (sortie 0).
 * Usage : node remotion/scripts/publish-pinterest.mjs <video.mp4> [--dry-run]
 */
import fs from "fs";
import path from "path";
import { publicFileUrl } from "./lib/cover-url.mjs";

const API = "https://zernio.com/api/v1";
const KEY = process.env.ZERNIO_API_KEY;
const args = process.argv.slice(2);
const video = args.find((a) => !a.startsWith("--"));
const dryRun = args.includes("--dry-run");
const warn = (title, msg) => console.log(`::warning title=${title}::${msg}`);

export const TABLEAUX = {
  sneakers: { nom: "Sneakers en promo", description: "Les sneakers en promo du jour dans les boutiques officielles, prix vérifiés chaque nuit par Goldeals Club." },
  vetements: { nom: "Streetwear en promo", description: "Sweats, vestes, t-shirts et pantalons streetwear en promo, sélectionnés chaque jour par Goldeals Club." },
  accessoires: { nom: "Accessoires en promo", description: "Casquettes, sacs, bonnets et accessoires de marque en promo, sélectionnés chaque jour par Goldeals Club." },
  enfants: { nom: "Sneakers et vêtements enfant en promo", description: "Les promos enfant du jour (sneakers et vêtements) dans les boutiques officielles, par Goldeals Club." },
};
const HASHTAGS = { sneakers: "#sneakers #baskets", vetements: "#streetwear #mode", accessoires: "#accessoires #streetwear", enfants: "#enfant #sneakers" };

const prix = (n) => `${Number(n).toLocaleString("fr-FR", { minimumFractionDigits: Number.isInteger(Number(n)) ? 0 : 2, maximumFractionDigits: 2 })} €`;
const remise = (o) => (o.originalPrice > o.salePrice ? Math.round((1 - o.salePrice / o.originalPrice) * 100) : 0);
const boutique = (o) => String(o.merchant || "").replace(/\s+(FR|EU|BE)$/i, "");
const marqueTag = (b) => (b ? `#${String(b).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]/g, "")}` : "");

/** Titre, description et lien d'une épingle (fonction pure, testée). */
export function epingle(o, theme) {
  const r = remise(o);
  const titre = `${o.title}${r ? ` à ${prix(o.salePrice)} (-${r} %)` : ` à ${prix(o.salePrice)}`}`.slice(0, 100);
  const description = [
    `${prix(o.salePrice)}${r ? ` au lieu de ${prix(o.originalPrice)} (-${r} %)` : ""} chez ${boutique(o)}.`,
    `Sélection du jour Goldeals Club : les promos des boutiques officielles, prix vérifiés chaque nuit, même prix qu'en direct.`,
    [HASHTAGS[theme] || "", "#bonplan #promo #soldes", marqueTag(o.brand)].filter(Boolean).join(" "),
  ].join("\n").slice(0, 800);
  const cat = o.category ? `cat=${encodeURIComponent(o.category)}&` : "";
  const lien = `https://www.goldealsclub.com/deal/${encodeURIComponent(o.id)}?${cat}utm_source=pinterest&utm_medium=social&utm_campaign=epingle`;
  return { titre, description, lien };
}

const api = async (method, p, body) => {
  const r = await fetch(`${API}${p}`, {
    method,
    headers: { Authorization: `Bearer ${KEY}`, ...(body ? { "Content-Type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok || data.error) throw new Error(`${method} ${p} → ${r.status} ${JSON.stringify(data.error || data).slice(0, 300)}`);
  return data;
};

async function main() {
  if (!video) { console.error("Usage : publish-pinterest.mjs <video.mp4> [--dry-run]"); process.exit(1); }
  const theme = (path.basename(video).match(/^goldeals-tiktok-([a-z]+)-/) || [])[1] || "sneakers";
  const photos = [1, 2, 3, 4, 5].map((i) => video.replace(/\.mp4$/, `.carrousel-${i}.jpg`)).filter((f) => fs.existsSync(f));
  const manifest = video.replace(/\.mp4$/, ".deals.json");
  const offres = fs.existsSync(manifest) ? JSON.parse(fs.readFileSync(manifest, "utf8")) : [];
  if (!photos.length || offres.length < photos.length) {
    console.log(`ℹ️  Pinterest : images ou articles absents (${photos.length} images, ${offres.length} articles), rien à épingler.`);
    return;
  }
  const pins = photos.map((f, i) => ({ fichier: f, ...epingle(offres[i], theme) }));
  if (dryRun) { console.log(`— Pinterest (simulation), tableau « ${TABLEAUX[theme]?.nom} » —\n${JSON.stringify(pins, null, 2)}`); return; }
  if (!KEY) { console.log("ℹ️  ZERNIO_API_KEY absent : Pinterest désactivé."); return; }

  const { accounts = [] } = await api("GET", "/accounts");
  const wanted = process.env.ZERNIO_PINTEREST_ACCOUNT_ID;
  const compte = accounts.find((a) => a.platform === "pinterest" && (!wanted || a._id === wanted));
  if (!compte) { console.log("ℹ️  Aucun compte Pinterest relié dans Zernio : pas d'épingles (à relier dans le tableau de bord Zernio)."); return; }
  const accountId = compte._id;
  const profileId = compte.profileId?._id || compte.profileId;

  // Tableau du thème (créé la première fois).
  const t = TABLEAUX[theme] || TABLEAUX.sneakers;
  const { boards = [] } = await api("GET", `/accounts/${accountId}/pinterest-boards`);
  let board = boards.find((b) => String(b.name).toLowerCase() === t.nom.toLowerCase());
  if (!board) {
    board = (await api("POST", `/accounts/${accountId}/pinterest-boards`, { name: t.nom, description: t.description, privacy: "PUBLIC" })).board;
    console.log(`📌 Tableau Pinterest créé : ${t.nom}`);
  }

  // Pas de doublon : une épingle déjà programmée ou publiée vers la même fiche est sautée.
  const deja = JSON.stringify(await api("GET", "/posts?platform=pinterest&limit=100").catch(() => ({})));
  let n = 0;
  for (const [i, p] of pins.entries()) {
    if (deja.includes(p.lien.split("?")[0])) { console.log(`   ↷ déjà épinglé : ${p.titre}`); continue; }
    try {
      const url = await publicFileUrl(p.fichier);
      if (!url) throw new Error("image non mise en ligne");
      const quand = new Date(Date.now() + i * 60 * 60 * 1000 + 2 * 60 * 1000).toISOString();
      await api("POST", "/posts", {
        content: p.description,
        ...(profileId ? { profileId } : {}),
        mediaItems: [{ type: "image", url }],
        platforms: [{ platform: "pinterest", accountId, platformSpecificData: { title: p.titre, boardId: board.id, link: p.lien } }],
        ...(i === 0 ? { publishNow: true } : { scheduledFor: quand }),
      });
      n++;
    } catch (e) {
      warn("Pinterest", `épingle « ${p.titre} » non publiée : ${e.message}`);
    }
  }
  console.log(`✅ Pinterest : ${n} épingle(s) sur le tableau « ${t.nom} » (une par heure).`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((e) => warn("Pinterest", `Épingles non publiées : ${e.message}`));
}
