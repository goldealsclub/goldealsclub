#!/usr/bin/env node
/**
 * Vidéo « concept » des soldes (composition concept-soldes, src/ConceptSoldes.tsx).
 *
 *   node scripts/generate-concept.mjs [--mode=avant|pendant] [--out=/mnt/documents/concept]
 *
 * Une offre par boutique partenaire, choisie dans le catalogue du jour (public/deals.json) :
 * grande marque, vraie remise (25 à 75 %), prix confirmé sur la page de la boutique au moment
 * du rendu (même contrôle que les vidéos quotidiennes), photo détourée par l'IA.
 * Logos : logos officiels des boutiques déjà utilisés par le site (src/assets/partner-*).
 *
 * Sorties : concept-soldes.mp4 (avec musique), planche.jpg (une image par scène, pour la
 * validation par Goldy avant toute publication) et offres.json (liens et prix montrés).
 * Rien n'est publié par ce script.
 */
import fs from "fs";
import path from "path";
import { fileURLToPath, pathToFileURL } from "url";
import { execFileSync } from "child_process";
import { createHash } from "crypto";
import { imageSize } from "image-size";
import { bundle } from "@remotion/bundler";
import { openBrowser, renderMedia, renderStill, selectComposition } from "@remotion/renderer";
import { loadDeals } from "./lib/load-deals.mjs";
import { checkLiveOffer } from "./lib/live-offer.mjs";
import { fetchStudioImage, fetchStudioRaw } from "./lib/studio-image.mjs";
import { clearBorder, coupeEnHaut, pointAttache, recadrerPorte, trimToContent, typeDeVue } from "./lib/studio-cutout.mjs";
import { geminiSpeak, ffDuration } from "../../scripts/promo/gemini-voix.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");
const repo = path.resolve(root, "..");
const arg = (k, d) => (process.argv.find((a) => a.startsWith(`--${k}=`)) || "").split("=")[1] || d;
// --format=voix (par défaut) : vidéo rythmée avec la voix off Gemini de la vidéo de présentation ;
// --format=sobre : première version sans voix (composition concept-soldes).
// --format=vintage : même scénario et même voix, habillage « affiche américaine des années 50 » (composition soldes-vintage).
const FORMAT = ["sobre", "vintage"].includes(arg("format", "voix")) ? arg("format", "voix") : "voix";
// --test : séquence courte (accroche + première offre) pour valider le rendu avant la vidéo complète.
const TEST = process.argv.includes("--test");
// --images : seulement les images fixes de chaque scène, avec les vraies offres du jour (aucune voix, aucune vidéo)
const IMAGES = process.argv.includes("--images");
// --sans-voix : vidéo complète animée, musique seule (durées de scène types), pour juger le mouvement
// avant d'utiliser le quota de voix Gemini. Jamais publiée.
const SANS_VOIX = process.argv.includes("--sans-voix");
const COMPO = FORMAT === "vintage" ? "soldes-vintage" : "soldes-voix";
const PREFIXE = FORMAT === "vintage" ? `soldes-vintage${TEST ? "-test" : SANS_VOIX ? "-sans-voix" : ""}` : "soldes-voix";
// --mode=auto : d'après la date à Paris — « avant » du 1er au 5 janvier 2027 (« Les soldes arrivent »),
// « pendant » du 6 janvier au 2 février 2027 (« C'est les soldes ») ; hors de ces dates, rien n'est fabriqué.
const JOUR_PARIS = new Date().toLocaleDateString("fr-CA", { timeZone: "Europe/Paris" });
const modeDuJour = () => (JOUR_PARIS >= "2027-01-01" && JOUR_PARIS <= "2027-01-05" ? "avant"
  : JOUR_PARIS >= "2027-01-06" && JOUR_PARIS <= "2027-02-09" ? "pendant" : null);
const MODE_DEMANDE = arg("mode", FORMAT === "voix" ? "pendant" : "avant");
const MODE = MODE_DEMANDE === "auto" ? modeDuJour() : MODE_DEMANDE === "pendant" ? "pendant" : "avant";
if (!MODE) {
  console.log(`ℹ️  ${JOUR_PARIS} : hors période des soldes d'hiver (1er janvier – 9 février 2027), pas de vidéo.`);
  process.exit(0);
}
const OUT = arg("out", "/mnt/documents/concept");
const CACHE_VOIX = arg("cache-voix", ""); // dossier des prises de voix déjà faites
// --controle=selection.json : contrôle avant export d'une campagne déjà montée (offres choisies avec Goldy) :
// présence dans le catalogue du jour, prix, remises, boutiques, disponibilité sur la page du marchand,
// chiffres du site, et vitrine du jour (avec identifiants). Aucune nouvelle sélection, aucune vidéo, rien de publié.
const CONTROLE = arg("controle", "");
// 5 offres présentées une par une + 1 offre forte pour l'accroche (prix visible avant 2 s, sans la répéter ensuite).
const NB = 6;
const NB_MIN = 5;
fs.mkdirSync(OUT, { recursive: true });

// Garder en phase avec CONCEPT dans src/ConceptSoldes.tsx (images à 30 i/s).
const CONCEPT = { hook: 78, concept: 96, deal: 84, trust: 84, outro: 102 };
const FPS = 30;

// Boutiques mises en avant, dans l'ordre de préférence (logo officiel lisible sur fond clair).
const BOUTIQUES = [
  ["JD Sports FR", "JD Sports", "partner-jdsports.png"],
  ["Snipes EU", "Snipes", "partner-snipes.svg"],
  ["Atmosfera Sport FR", "Atmosfera Sport", "partner-atmosferasport.png"],
  ["Blue Tomato FR", "Blue Tomato", "partner-bluetomato.svg", 1.3], // logo vectoriel officiel (blue-tomato.com)
  ["DressInn FR", "DressInn", "partner-dressinn.svg"],
  ["Direct Running FR", "Direct Running", "partner-directrunning.svg"],
  ["Superdry FR", "Superdry", "partner-superdry.svg"],
  ["Sneakin FR", "Sneakin", "partner-sneakin.svg"],
  ["Basket Center FR", "Basket Center", "partner-basketcenter.svg"],
  ["PlanetFoot", "Planet Foot", "partner-planetfoot.png"],
  ["Geographical Norway FR", "Geographical Norway", "partner-geographicalnorway.png"],
  ["Puma FR", "PUMA", "partner-puma.svg"],
  ["Wilson FR", "Wilson", "partner-wilson.svg"],
];
// Mur des partenaires (scène 2).
const MUR = ["JD Sports FR", "Snipes EU", "DressInn FR", "Blue Tomato FR", "Atmosfera Sport FR", "Superdry FR", "Puma FR", "Wilson FR", "Geographical Norway FR"];

// Grandes marques reconnues en un coup d'œil (ordre = priorité).
const MARQUES = ["adidas", "nike", "jordan", "new balance", "asics", "the north face", "carhartt wip", "puma", "salomon",
  "converse", "vans", "patagonia", "columbia", "timberland", "reebok", "napapijri", "helly hansen", "hoka", "on", "superdry",
  "geographical norway", "wilson", "dickies", "levi's"];
const HORS = /enfant|kids|b[ée]b[ée]s?|babies|baby|infant|junior|fille|gar[çc]on|toddler|\b(TD|PS|GS)\b|crampons?|\bFG\b|\bSG\b|\bAG\b|futsal|football|rugby|chaussettes?|maillot de bain/i;
// Répartition voulue : 3 paires de baskets, une veste, un sweat.
const VOULUES = ["sneakers", "sneakers", "vestes", "sneakers", "hoodies"];

const nom = (m) => (BOUTIQUES.find((b) => b[0] === m) || [m, m.replace(/\s+(FR|EU)$/, "")])[1];
const assets = path.join(repo, "src/assets");
const publicDir = path.join(root, "public/concept");
fs.rmSync(publicDir, { recursive: true, force: true });
fs.mkdirSync(publicDir, { recursive: true });

/** Copie un logo dans public/concept et dit s'il est presque carré. */
function logo(fichier, echelle) {
  const src = path.join(assets, fichier);
  fs.copyFileSync(src, path.join(publicDir, fichier));
  let carre = false;
  try { const d = imageSize(fs.readFileSync(src)); carre = d.width && d.height ? d.width / d.height < 1.6 : false; } catch {}
  return { src: `concept/${fichier}`, carre, ...(echelle ? { echelle } : {}) };
}

/**
 * Nom commercial court pour la fiche de prix (la marque est écrite au-dessus) : sans la marque, sans
 * « chaussures / baskets / homme / femme », sans couleur ; 30 caractères au plus, coupé entre deux mots,
 * jamais de points de suspension. « Chaussures de Running Asics Gel-Lyte Femme » → « Gel-Lyte ».
 */
const COULEURS = /\b(noire?s?|blanc(he)?s?|grise?s?|beiges?|bleue?s?|marine|rouges?|roses?|verte?s?|kaki|marron|brun|jaunes?|orange|violet(te)?|cr[eè]me|[eé]cru|bordeaux|multicolore|argent|dor[eé]e?|black|white|gr[ae]y|navy|blue|red|green|pink|brown|cream|sand|olive|taupe)\b/gi;
const GENERIQUES = /\b(chaussures?( de (running|sport|ville|basket|skate))?|baskets?|sneakers?|running|pour|hommes?|femmes?|enfants?|junior|kids?|unisexe|mixte|gar[cç]on|filles?|adultes?|originals)\b/gi;
const MINUSCULES = new Set(["à", "a", "de", "du", "des", "la", "le", "les", "en", "et", "avec", "sans", "au", "aux", "capuche", "zip", "demi-zip", "col", "manches", "longues", "courtes", "rond", "matelassée", "matelassé", "doublée", "imperméable", "coupe-vent"]);
function nomCourt(d) {
  const marque = String(d.brand || "").trim();
  const esc = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  let t = String(d.titreBrut || d.title || "").replace(/\(.*?\)/g, " ").replace(/\s[-–|]\s.*$/, " ");
  // la marque une seule fois (première occurrence) : « Jordan Air Jordan 1 » → « Air Jordan 1 »
  if (marque) t = t.replace(new RegExp(`(^|\\s)${esc(marque)}(?=\\s|$)`, "i"), " ");
  t = t.replace(GENERIQUES, " ").replace(COULEURS, " ").replace(/\s\d\s*$/, " ").replace(/\s+/g, " ").trim().replace(/[.,;:]+$/, "");
  // type de chaussure placé devant (« … Raphia Espadrille » → « Espadrille … ») : il reste après la coupe à 30 caractères
  const type = t.match(/\b(espadrilles?|mules?|sandales?|bottines?|boots?|sabots?|claquettes?)\b/i);
  if (type && !t.toLowerCase().startsWith(type[0].toLowerCase())) t = `${type[0]} ${t.replace(type[0], " ")}`.replace(/\s+/g, " ").trim();
  let mots = t.split(" ").filter(Boolean).map((m, i) => (i > 0 && MINUSCULES.has(m.toLowerCase()) ? m.toLowerCase()
    : /^(i{1,3}|iv|vi{0,3}|ix)$/i.test(m) ? m.toUpperCase() // chiffres romains : « Iii » → « III »
    : m === m.toLowerCase() && /^[a-zà-ÿ]/.test(m) ? (m.includes("-") ? m.split("-").map((p) => p.charAt(0).toUpperCase() + p.slice(1)).join("-") : m.charAt(0).toUpperCase() + m.slice(1)) : m));
  while (mots.length > 1 && mots.join(" ").length > 30) mots.pop();
  while (mots.length > 1 && MINUSCULES.has(mots[mots.length - 1].toLowerCase())) mots.pop(); // pas de « Sweat à » en fin de nom
  const n = mots.join(" ");
  if (n) return n.charAt(0).toUpperCase() + n.slice(1);
  return { sneakers: "Sneakers", vestes: "Veste", hoodies: "Sweat" }[d.categorie] || "Article";
}
/** Titre lisible : la marque devant si le titre ne la cite pas (« 1906 » → « New Balance 1906 »), sans « Chaussures ». */
function titreVideo(d) {
  let t = String(d.title || "").replace(/\s+/g, " ").trim();
  const marque = String(d.brand || "").toLowerCase();
  if (marque && t.toLowerCase().startsWith(`chaussures ${marque}`)) t = t.slice("chaussures ".length);
  if (marque && !t.toLowerCase().includes(marque)) t = `${d.brand} ${t}`;
  return t;
}

// ── 1. Catalogue du jour et candidats ─────────────────────────────
// Hors saison (octobre à mars) : modèles d'été écartés de la vidéo
const MOIS = Number(JOUR_PARIS.slice(5, 7));
const HORS_SAISON = MOIS >= 10 || MOIS <= 3 ? /espadrille|sandale|claquette|\btongs?\b|\bmules?\b|slide/i : /doudoune|parka|moon ?boot/i;
const tous = await loadDeals({ localPath: path.join(repo, "public/deals.json") });
const rangMarque = (b) => { const i = MARQUES.indexOf(String(b || "").toLowerCase()); return i < 0 ? 99 : i; };
const candidats = tous.filter((d) =>
  BOUTIQUES.some((b) => b[0] === d.merchant) && rangMarque(d.brand) < 99 && d.image_url && d.product_url &&
  Number(d.sale_price) >= 20 && d.original_price > d.sale_price &&
  d.discount_percent >= 25 && d.discount_percent <= 75 &&
  ["sneakers", "vestes", "hoodies"].includes(d.category) && !HORS.test(d.title || "") && !HORS_SAISON.test(d.title || ""));
console.log(`🛍️  ${candidats.length} offres candidates dans ${new Set(candidats.map((d) => d.merchant)).size} boutiques`);

// Modèles que tout le monde reconnaît : mis en avant avant les autres.
const ICONES = /samba|gazelle|campus|spezial|superstar|stan smith|forum|handball|\b(530|9060|2002r|1906r?|550|327|990|574)\b|air force|\baf ?1\b|dunk|air max|jordan 1|\bretro\b|gel-?(nyc|kayano|1130|lyte)|speedcat|palermo|suede|chuck|old skool|xt-6|nuptse|denali|retro x|better sweater/i;
// « Les soldes arrivent » : modèles reconnus d'abord (le désir) ; « C'est les soldes » : les plus fortes remises
// d'abord, et les boutiques parcourues dans l'autre sens : deux sélections différentes le même jour (27/12).
const score = MODE === "pendant"
  ? (d) => d.discount_percent * 1.5 - rangMarque(d.brand) * 2 + (ICONES.test(d.title || "") ? 20 : 0) + (d.popularity || 0) * 0.1
  : (d) => d.discount_percent - rangMarque(d.brand) * 2 + (ICONES.test(d.title || "") ? 45 : 0) + (d.popularity || 0) * 0.1;
const JOURS_AVANT = Math.max(1, Math.round((Date.parse("2027-01-06") - Date.parse(JOUR_PARIS)) / 86400000));

// ── 2. Une offre par boutique : prix confirmé sur la page, photo détourée ──
const retenues = [];
const audit = [];
const restantes = [...VOULUES];
const modeles = new Set();
const marques = new Set(); // une marque différente par offre, pour varier
// Boutiques d'une seule marque (Superdry, Puma…) servies d'abord : leur marque est réservée, et les
// boutiques multimarques en choisissent une autre (pas deux Superdry dans la même vidéo).
const monoMarque = (m) => MARQUES.includes(String(m).toLowerCase().replace(/\s*&\s*co$/, ""));
const ordreBoutiques = (MODE === "pendant" ? [...BOUTIQUES].reverse() : BOUTIQUES).slice().sort((a, b) => monoMarque(b[0]) - monoMarque(a[0]));
for (const [merchant, , fichierLogo, echelle] of (CONTROLE ? [] : ordreBoutiques)) {
  if (retenues.length >= NB) break;
  const parBoutique = candidats.filter((d) => d.merchant === merchant).sort((a, b) => score(b) - score(a));
  const libre = (d) => !marques.has(String(d.brand).toLowerCase());
  const voulues = parBoutique.filter((d) => restantes.includes(d.category) && libre(d));
  const ordre = [...voulues, ...parBoutique.filter((d) => libre(d) && !voulues.includes(d)), ...parBoutique.filter((d) => !libre(d))];
  for (const d of ordre.slice(0, 12)) {
    const cle = `${String(d.brand).toLowerCase()}|${String(d.title).toLowerCase().replace(/\s+/g, " ").slice(0, 28)}`;
    if (modeles.has(cle)) continue;
    const live = await checkLiveOffer({ productUrl: d.product_url, salePrice: Number(d.sale_price) });
    audit.push({ merchant, title: d.title, prixFlux: d.sale_price, ...live });
    if (live.status !== "ok") { console.log(`   ⏭️  ${nom(merchant)} — ${d.title.slice(0, 45)} — ${live.status} (${live.detail})`); continue; }
    // la page vérifiée doit bien être celle du produit (marque ou modèle présent dans son titre)
    if (live.pageTitle) {
      const norme = (t) => String(t).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
      const page = norme(live.pageTitle);
      const generiques = /^(chaussures?|baskets?|sneakers?|homme|femme|enfant|mixte|pour|avec|the|and|noir|blanc|veste|sweat)$/;
      const mots = norme(d.title).split(/[^a-z0-9]+/).filter((m) => m.length >= 3 && !generiques.test(m));
      if (!page.includes(norme(d.brand)) && !mots.some((m) => page.includes(m))) {
        console.log(`   ⏭️  ${nom(merchant)} — ${d.title.slice(0, 45)} — la page ne correspond pas au produit (« ${live.pageTitle.slice(0, 50)} ») : écartée`);
        continue;
      }
    }
    // prix de départ : celui publié par le marchand s'il est lisible ; sinon une remise énorme est jugée douteuse
    const ref = Number(live.livePriceReference) || 0;
    const ancienConfirme = ref > 0 && Math.abs(ref - Number(d.original_price)) <= Math.max(0.5, ref * 0.02);
    if (ref > 0 && !ancienConfirme) d.original_price = ref;
    if (!ancienConfirme && Number(d.discount_percent) >= 70) {
      console.log(`   ⏭️  ${nom(merchant)} — ${d.title.slice(0, 45)} — prix de départ ${d.original_price} € non confirmé pour −${d.discount_percent} % : écartée`);
      continue;
    }
    if (live.livePrice && Math.abs(live.livePrice - Number(d.sale_price)) >= 0.01) {
      d.sale_price = live.livePrice;
      d.discount_percent = Math.round((1 - d.sale_price / d.original_price) * 100);
      if (d.discount_percent < 20) continue;
    }
    let photo, forme = {};
    try {
      const { buf } = await fetchStudioImage(d.image_url);
      let propre = buf;
      try { propre = trimToContent(clearBorder(buf)); } catch {}
      if (coupeEnHaut(buf)) throw new Error("sujet coupé en haut de la photo (visage coupé)");
      photo = `concept/offre-${retenues.length + 1}.png`;
      fs.writeFileSync(path.join(root, "public", photo), propre);
      // vêtement porté sur une photo très haute : cadré de la tête aux cuisses (photo d'origine, simplement recadrée)
      if (["hoodies", "vestes"].includes(d.category)) { try { propre = recadrerPorte(propre, 1.45); fs.writeFileSync(path.join(root, "public", photo), propre); } catch {} }
      try { forme = pointAttache(propre); } catch {}
      if (/chaussure|sneaker|basket|running/i.test(`${d.category} ${d.title}`)) {
        const vue = typeDeVue(propre);
        if (vue === "dessus") throw new Error("photo vue du dessus, on cherche une vue de profil");
        forme.vue = vue;
      }
    } catch (e) {
      console.log(`   ⏭️  ${nom(merchant)} — ${d.title.slice(0, 45)} — photo refusée (${e.message})`);
      continue;
    }
    const l = logo(fichierLogo, echelle);
    retenues.push({ title: titreVideo(d), brand: d.brand, merchant: nom(merchant), merchantLogo: l.src, logoCarre: l.carre, logoEchelle: l.echelle, imageUrl: photo, ...forme,
      salePrice: Number(d.sale_price), originalPrice: Number(d.original_price), discountPercent: Number(d.discount_percent),
      lien: d.product_url, id: d.id, categorie: d.category, titreBrut: d.title, nom: nomCourt({ ...d, titreBrut: d.title, categorie: d.category }),
      prixVerifie: live.status === "ok", ancienConfirme });
    modeles.add(cle);
    marques.add(String(d.brand).toLowerCase());
    const i = restantes.indexOf(d.category);
    if (i >= 0) restantes.splice(i, 1);
    console.log(`   ✔︎ ${nom(merchant)} — ${d.brand} — ${d.title.slice(0, 50)} — ${d.sale_price} € au lieu de ${d.original_price} € (${live.detail})`);
    break;
  }
}
if (!CONTROLE && retenues.length < NB_MIN) {
  fs.writeFileSync(path.join(OUT, "offres.json"), JSON.stringify({ retenues, audit }, null, 2));
  throw new Error(`seulement ${retenues.length} offre(s) confirmée(s) sur ${NB_MIN} : vidéo non fabriquée (voir offres.json)`);
}
// Offre de l'accroche : la plus forte (sneakers reconnues d'abord, puis la remise). Avec 6 offres, elle n'est
// pas répétée dans les 5 qui suivent ; avec 5 seulement, elle reste aussi l'offre 1.
const forceAccroche = (d) => (d.categorie === "sneakers" ? 40 : 0) + (ICONES.test(d.titreBrut || "") ? 30 : 0) + d.discountPercent;
const iAccroche = retenues.reduce((b, d, i) => (forceAccroche(d) > forceAccroche(retenues[b]) ? i : b), 0);
const offreAccroche = retenues[iAccroche];
if (retenues.length > NB_MIN) retenues.splice(iAccroche, 1);
else { retenues.splice(iAccroche, 1); retenues.unshift(offreAccroche); }

// ═════════════════════════════════════════════════════════════════
// Format « voix » : la voix Gemini de la vidéo de présentation présente chaque offre.
// ═════════════════════════════════════════════════════════════════
const MARQUE_PARLEE = { "adidas": "adidas", "new balance": "New Balance", "puma": "Puma", "asics": "Asics", "nike": "Nike", "jordan": "Jordan",
  "the north face": "The North Face", "carhartt wip": "Carhartt", "salomon": "Salomon", "converse": "Converse", "vans": "Vans", "patagonia": "Patagonia",
  "columbia": "Columbia", "timberland": "Timberland", "reebok": "Reebok", "napapijri": "Napapijri", "helly hansen": "Helly Hansen", "hoka": "Hoka",
  "on": "On", "superdry": "Superdry", "geographical norway": "Geographical Norway", "wilson": "Wilson", "dickies": "Dickies", "levi's": "Levi's" };
const BOUTIQUE_PARLEE = { "DressInn": "Dress Inn", "Planet Foot": "Planet Foot" };
// Modèles connus, écrits comme on les prononce (« dix-neuf zéro six » pour la 1906).
const MODELES = [
  [/air jordan 1|jordan 1\b/i, "Air Jordan 1", true], [/air force 1|\baf ?1\b/i, "Air Force 1"], [/air max plus|\btn\b/i, "Air Max Plus"],
  [/air max/i, "Air Max"], [/dunk/i, "Dunk"], [/campus/i, "Campus"], [/samba/i, "Samba"], [/gazelle/i, "Gazelle"], [/spezial/i, "Spezial"],
  [/superstar/i, "Superstar"], [/stan smith/i, "Stan Smith"], [/forum/i, "Forum"], [/\b1906r?\b/i, "dix-neuf zéro six"], [/\b9060\b/, "quatre-vingt-dix soixante"],
  [/\b2002r\b/i, "2002 R"], [/\b(530|550|327|574|990|480|740)\b/, null], [/gel-?nyc/i, "Gel NYC"], [/gel-?kayano/i, "Gel Kayano"], [/gel-?1130/i, "Gel 1130"],
  [/gel-?lyte/i, "Gel Lyte"], [/palermo/i, "Palermo"], [/speedcat/i, "Speedcat"], [/suede/i, "Suede"], [/chuck/i, "Chuck Taylor"], [/old skool/i, "Old Skool"],
  [/xt-?6/i, "XT-6"], [/club c/i, "Club C"], [/classic leather/i, "Classic Leather"], [/ultraboost/i, "Ultraboost"], [/supernova/i, "Supernova"],
];

/** « la New Balance dix-neuf zéro six », « l'adidas Campus », « cette veste Asics »… et si c'est un pluriel. */
function nomParle(d) {
  const t = String(d.titreBrut || d.title || "");
  // Chez Superdry, « ce sweat » suffit (pas « ce sweat Superdry »).
  const memeNom = String(d.merchant).toLowerCase() === String(d.brand).toLowerCase();
  const marque = MARQUE_PARLEE[String(d.brand).toLowerCase()] || d.brand;
  const suffixe = memeNom ? "" : ` ${marque}`;
  if (d.categorie === "sneakers") {
    for (const [re, nomModele, sansMarque] of MODELES) {
      const m = t.match(re);
      if (!m) continue;
      const modele = nomModele || m[1];
      const n = sansMarque ? modele : `${marque} ${modele}`;
      return { n: /^[aeiouyéh]/i.test(n) ? `l'${n}` : `la ${n}`, pluriel: false };
    }
    const court = nomCourt(d);
    if (/^[A-Z0-9][\w.'-]*( [A-Z0-9][\w.'-]*)?$/.test(court) && !/^(sneakers|baskets|article)$/i.test(court)) {
      const n2 = `${marque} ${court}`;
      return { n: /^[aeiouyéh]/i.test(n2) ? `l'${n2}` : `la ${n2}`, pluriel: false };
    }
    return { n: `ces baskets${suffixe}`, pluriel: true };
  }
  // Le titre prime sur la catégorie (« Patagonia Retro Pile Veste » est rangée dans les sweats).
  const type = /doudoune/i.test(t) ? "cette doudoune" : /parka/i.test(t) ? "cette parka" : /\bveste|blouson|coupe-vent/i.test(t) ? "cette veste"
    : /polaire|fleece/i.test(t) ? "cette polaire" : null;
  if (type) return { n: `${type}${suffixe}`, pluriel: false };
  if (/cardigan|\bgilet/i.test(t)) return { n: `ce gilet${suffixe}`, pluriel: false };
  if (d.categorie === "vestes") return { n: `cette veste${suffixe}`, pluriel: false };
  if (d.categorie === "hoodies") return { n: `${/capuche|hoodie/i.test(t) ? "ce sweat à capuche" : "ce sweat"}${suffixe}`, pluriel: false };
  return { n: `cet article${suffixe}`, pluriel: false };
}
const prixParle = (v) => {
  const e = Math.floor(v + 1e-6), c = Math.round((v - e) * 100);
  return c ? `${e} euros ${String(c).padStart(2, "0")}` : `${e} euros`;
};
function phraseOffre(d, i) {
  const S = BOUTIQUE_PARLEE[d.merchant] || d.merchant;
  const { n, pluriel } = nomParle(d);
  const P = prixParle(d.salePrice), pct = Math.round(d.discountPercent);
  // Phrases courtes (une offre ≈ 3 s) ; tournures variées d'une offre à l'autre.
  // Le prix est dit tôt dans la phrase : il tombe à l'image en même temps (27/12).
  const N = n.charAt(0).toUpperCase() + n.slice(1);
  const modeles = [
    `${N} à ${P}, chez ${S} !`,
    `${N} ${pluriel ? "passent" : "passe"} à ${P} chez ${S} !`,
    `${N} à seulement ${P}, chez ${S} !`,
    `Et ${n} à ${P}, moins ${pct} % !`,
    `${N} à ${P}, moins ${pct} % chez ${S} !`,
  ];
  const texte = modeles[i % modeles.length];
  return { texte, repere: texte.indexOf(P) / texte.length }; // repère : où la voix dit le prix
}

/**
 * La vitrine « Et ce n'est pas tout » : une vraie offre du catalogue par catégorie, pour montrer toute
 * la diversité de Goldeals Club (sneakers, casquette, sac, veste, sweat, t-shirt, doudoune, accessoire).
 * Photos détourées, sans prix ; les vues du dessus sont écartées.
 */
const RAYONS_VITRINE = [
  ["sneakers", (d, t) => d.category === "sneakers"],
  ["casquette", (d, t) => d.category === "accessoires" && /casquette|\bcap\b|\bbob\b|bonnet/.test(t)],
  ["sac", (d, t) => d.category === "accessoires" && /\bsac\b|sacoche|backpack|banane|tote/.test(t)],
  ["veste", (d, t) => d.category === "vestes" && !/doudoune|puffer|\bdown\b/.test(t)],
  ["sweat", (d, t) => d.category === "hoodies"],
  ["t-shirt", (d, t) => d.category === "t-shirts"],
  ["doudoune", (d, t) => d.category === "vestes" && /doudoune|puffer|\bdown\b/.test(t)],
  ["accessoire", (d, t) => d.category === "accessoires" && !/casquette|\bcap\b|\bbob\b|bonnet|\bsac\b|sacoche|backpack|banane|tote/.test(t)],
];
// Vitrine : remises sous 70 %, comme « jusqu'à −X % » de la carte (au-delà, une remise n'est retenue
// qu'avec un prix de départ confirmé) — sinon une étiquette afficherait plus que le maximum annoncé.
// Boutiques à écarter de la vitrine (contrôle d'une campagne sponsorisée : Blue Tomato exclu des publicités Meta)
let EXCLURE_VITRINE = [];
async function choisirMontage(dejaVus, enDirect = false) {
  const vus = new Set(dejaVus);
  const items = [];
  const parMarque = new Map();
  const vivier = tous.filter((d) => !vus.has(d.id) && BOUTIQUES.some((b) => b[0] === d.merchant) && !EXCLURE_VITRINE.some((x) => String(d.merchant).toLowerCase().startsWith(x.toLowerCase())) && rangMarque(d.brand) < 99 && d.image_url &&
    Number(d.sale_price) >= 10 && d.original_price > d.sale_price && d.discount_percent >= 20 && d.discount_percent < 70 && !HORS.test(d.title || ""))
    .sort((a, b) => score(b) - score(a));
  for (const [categorie, test] of RAYONS_VITRINE) {
    for (const d of vivier) {
      const m = String(d.brand).toLowerCase();
      if (vus.has(d.id) || (parMarque.get(m) || 0) >= 2 || !test(d, String(d.title || "").toLowerCase())) continue;
      try {
        const { buf } = await fetchStudioImage(d.image_url);
        let propre = buf;
        try { propre = trimToContent(clearBorder(buf)); } catch {}
        if (categorie === "sneakers" && typeDeVue(propre) === "dessus") continue;
        if (coupeEnHaut(buf)) continue; // personnage coupé par le haut de la photo (visage coupé) : écarté
        let page = null;
        if (enDirect) {
          page = await checkLiveOffer({ productUrl: d.product_url, salePrice: Number(d.sale_price) });
          if (page.status !== "ok") { console.log(`   ⏭️  vitrine ${categorie} — ${d.title.slice(0, 40)} — ${page.status}`); continue; }
          if (page.livePrice && Math.abs(page.livePrice - Number(d.sale_price)) >= 0.01) continue; // prix différent sur la page : on prend le suivant
        }
        const src = `concept/montage-${items.length + 1}.png`;
        fs.writeFileSync(path.join(root, "public", src), propre);
        items.push({ src, brand: MARQUE_PARLEE[m] || d.brand, categorie, ratio: pointAttache(propre).ratio,
          remise: Math.round((1 - d.sale_price / d.original_price) * 100), verifie: d.verif === "partenaire" || page?.status === "ok",
          id: d.id, titre: d.title, boutique: d.merchant, prix: Number(d.sale_price), ancien: Number(d.original_price), ...(page ? { page: page.detail } : {}) });
        parMarque.set(m, (parMarque.get(m) || 0) + 1);
        vus.add(d.id);
        break;
      } catch {}
    }
  }
  console.log(`🪟 vitrine : ${items.map((i) => `${i.categorie} (${i.brand})`).join(", ")}`);
  return items;
}

/** Légende des réseaux : accroche sur le premier article, puis les 5 offres avec leur lien. */
function legende(offres, mode) {
  const fmt = (n) => (Number(n) || 0).toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " €";
  const nomDe = (d) => (d.title.toLowerCase().includes(String(d.brand || "").toLowerCase()) ? d.title : `${d.brand} ${d.title}`);
  const h = offres[0];
  const prixDe = (d) => `${fmt(d.salePrice)} au lieu de ${fmt(d.originalPrice)} (-${Math.round(d.discountPercent)} %)`;
  const tag = (b) => "#" + String(b || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]/g, "");
  const marques = [...new Set(offres.map((d) => tag(d.brand)).filter((t) => t.length > 2))];
  return [
    mode === "pendant" ? `🔥 Soldes : ${nomDe(h)} à ${prixDe(h)}` : `⏳ Les soldes arrivent ! ${nomDe(h)} déjà à ${prixDe(h)}`,
    mode === "pendant" ? "Les meilleures affaires des soldes du jour, dénichées par Goldeals Club" : "Soldes d'hiver le mercredi 6 janvier à 8 h : en attendant, les meilleures promos du jour",
    "",
    ...offres.map((d, i) => `${i + 1}. Chez ${d.merchant} — ${nomDe(d)} — ${prixDe(d)}${d.id ? `\n   👉 https://www.goldealsclub.com/deal/${encodeURIComponent(d.id)}` : ""}`),
    "",
    "👉 Toutes les promos, actualisées chaque nuit : https://www.goldealsclub.com",
    "📲 Sur Instagram les liens ne sont pas cliquables : tous les articles de cette vidéo sont sur goldealsclub.com (lien en bio)",
    "📲 Les bons plans en direct sur Telegram : t.me/goldealsclub",
    "",
    [...new Set(["#soldes", "#soldesdhiver", "#bonsplans", "#sneakers", "#streetwear", ...marques])].join(" "),
  ].join("\n") + "\n";
}

/**
 * Chiffres de la vidéo = chiffres du site : le catalogue passe par le même code que le site
 * (src/lib/data.ts, normalizeDeals), puis on compte les offres affichées, les boutiques (sans
 * « EU », « FR »…) et la plus forte remise cohérente sous 70 %. Repli : comptage direct du catalogue.
 */
async function chiffresSite() {
  try {
    const { build } = await import("esbuild");
    const sortie = path.join(OUT, "data-site.mjs");
    await build({ entryPoints: [path.join(repo, "src/lib/data.ts")], bundle: true, platform: "node", format: "esm", outfile: sortie, logLevel: "error",
      alias: { "@": path.join(repo, "src") }, loader: { ".jpg": "empty", ".png": "empty", ".svg": "empty" }, define: { "import.meta.env": "{}" } });
    const { normalizeDeals } = await import(pathToFileURL(sortie).href);
    const site = normalizeDeals(JSON.parse(fs.readFileSync(path.join(repo, "public/deals.json"), "utf8")));
    fs.rmSync(sortie, { force: true });
    const boutique = (m) => String(m).replace(/\s+(EU|FR|France|DE|UK)$/i, "").replace(/\s*\(.*\)$/, "").trim().toLowerCase();
    const coherente = (d) => { const s = +d.sale_price, o = +d.original_price, r = +d.discount_percent; return s >= 10 && o > s && r > 0 && r < 70 && Math.abs((1 - s / o) * 100 - r) <= 2; };
    const res = { nbOffres: site.length, nbBoutiques: new Set(site.map((d) => boutique(d.merchant))).size,
      remiseMax: site.reduce((m, d) => (coherente(d) ? Math.max(m, Math.floor(d.discount_percent)) : m), 0) };
    console.log(`📊 Chiffres du site : ${res.nbOffres} offres, ${res.nbBoutiques} boutiques, jusqu'à −${res.remiseMax} %`);
    return res;
  } catch (e) {
    console.log(`⚠️  chiffres du site indisponibles (${e.message}) : comptage direct du catalogue`);
    return { nbOffres: tous.length, nbBoutiques: new Set(tous.map((d) => d.merchant)).size,
      remiseMax: Math.max(...tous.filter((d) => d.original_price > d.sale_price && d.discount_percent < 70).map((d) => Math.floor(d.discount_percent)), 0) };
  }
}

async function controleCampagne() {
  const sel = JSON.parse(fs.readFileSync(CONTROLE, "utf8"));
  EXCLURE_VITRINE = sel.exclureBoutiques || [];
  const parId = new Map(tous.map((d) => [d.id, d]));
  const norme = (t) => String(t || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const rapport = { fabrique: new Date().toISOString(), catalogue: tous.length, offres: [], remplacements: [], vitrine: [], alertes: [] };
  const fiche = (d) => ({ id: d.id, titre: d.title, marque: d.brand, boutique: d.merchant, prix: Number(d.sale_price), ancien: Number(d.original_price),
    remise: Math.round((1 - d.sale_price / d.original_price) * 100), remiseCatalogue: Number(d.discount_percent), lien: d.product_url });
  const verifier = async (o, role) => {
    const r = { role, id: o.id, montre: { marque: o.brand, nom: o.nom, boutique: o.merchant, prix: o.salePrice, ancien: o.originalPrice, remise: Math.round((1 - o.salePrice / o.originalPrice) * 100) } };
    const d = parId.get(o.id);
    if (!d) { r.statut = "absente du catalogue du jour"; rapport.alertes.push(`${role} : ${o.brand} ${o.nom} n'est plus dans le catalogue`); return r; }
    r.catalogue = fiche(d);
    const live = await checkLiveOffer({ productUrl: d.product_url, salePrice: Number(d.sale_price) });
    r.page = { statut: live.status, detail: live.detail, prix: live.livePrice ?? null, ancien: live.livePriceReference ?? null, titre: live.pageTitle ?? null };
    const ecarts = [];
    if (Math.abs(Number(d.sale_price) - o.salePrice) >= 0.01) ecarts.push(`prix ${o.salePrice} → ${d.sale_price}`);
    if (Math.abs(Number(d.original_price) - o.originalPrice) >= 0.01) ecarts.push(`ancien prix ${o.originalPrice} → ${d.original_price}`);
    if (live.status !== "ok") ecarts.push(`page du marchand : ${live.status} (${live.detail})`);
    else if (live.livePrice && Math.abs(live.livePrice - o.salePrice) >= 0.01) ecarts.push(`prix sur la page : ${live.livePrice}`);
    r.statut = ecarts.length ? "à revoir" : "ok";
    if (ecarts.length) { r.ecarts = ecarts; rapport.alertes.push(`${role} : ${o.brand} ${o.nom} — ${ecarts.join(", ")}`); }
    return r;
  };
  const roles = [["offre vedette", sel.accroche], ...sel.deals.map((d, i) => [`offre ${i + 1}`, d])];
  for (const [role, o] of roles) rapport.offres.push(await verifier(o, role));
  // Offre absente : même modèle, même boutique, même prix (une autre couleur, par exemple), vérifiée sur la page, avec sa photo détourée
  for (const [i, r] of rapport.offres.entries()) {
    if (r.statut === "ok") continue;
    const o = roles[i][1];
    const modele = norme(o.nom).split(/[^a-z0-9]+/).filter((m) => m.length >= 2);
    const boutique = norme(o.merchant);
    const pareils = tous.filter((d) => d.id !== o.id && norme(d.brand) === norme(o.brand) && norme(d.merchant).startsWith(boutique) &&
      modele.every((m) => norme(d.title).split(/[^a-z0-9]+/).includes(m)) && Math.abs(Number(d.sale_price) - o.salePrice) < 0.01 && Math.abs(Number(d.original_price) - o.originalPrice) < 0.01 && !HORS.test(d.title || ""));
    for (const d of pareils.slice(0, 6)) {
      const live = await checkLiveOffer({ productUrl: d.product_url, salePrice: Number(d.sale_price) });
      if (live.status !== "ok") continue;
      try {
        const { buf } = await fetchStudioImage(d.image_url);
        let propre = buf;
        try { propre = trimToContent(clearBorder(buf)); } catch {}
        if (coupeEnHaut(buf)) continue;
        const forme = (() => { try { return pointAttache(propre); } catch { return {}; } })();
        if (/sneakers/.test(d.category)) { const vue = typeDeVue(propre); if (vue === "dessus") continue; forme.vue = vue; }
        fs.mkdirSync(path.join(OUT, "produits"), { recursive: true });
        const photo = `remplacement-${i}.png`;
        fs.writeFileSync(path.join(OUT, "produits", photo), propre);
        rapport.remplacements.push({ role: r.role, remplace: o.id, ...fiche(d), titreBrut: d.title, nom: nomCourt({ ...d, titreBrut: d.title, categorie: d.category }), photo, forme, page: live.detail });
        console.log(`   🔁 ${r.role} : ${d.title} — ${d.sale_price} € au lieu de ${d.original_price} € (${live.detail})`);
        break;
      } catch (e) { console.log(`   ⏭️  ${d.title} — photo refusée (${e.message})`); }
    }
  }
  // Offre nouvellement choisie (« photo »: true dans la sélection) : sa photo détourée, pour la vidéo et le site
  for (const [i, [role, o]] of roles.entries()) {
    if (!o.photo) continue;
    // plusieurs candidats possibles pour une place (« candidats ») : le premier dont la page et la photo détourée sont valables
    if (o.candidats) {
      fs.mkdirSync(path.join(OUT, "produits"), { recursive: true });
      for (const [j, id] of o.candidats.entries()) {
        const d = parId.get(id);
        if (!d) { console.log(`   ⏭️  ${role} : ${id} absent du catalogue`); continue; }
        const live = await checkLiveOffer({ productUrl: d.product_url, salePrice: Number(d.sale_price) });
        if (live.status !== "ok" && live.status !== "non-verifiable") { console.log(`   ⏭️  ${role} : ${d.title} — page ${live.status}`); continue; }
        if (live.status !== "ok") console.log(`   ⚠️  ${role} : ${d.title} — page non vérifiable (${live.detail}), photo essayée quand même`);
        try {
          const { buf } = await fetchStudioImage(d.image_url);
          let propre = buf;
          try { propre = trimToContent(clearBorder(buf)); } catch {}
          if (coupeEnHaut(buf)) { console.log(`   ⏭️  ${role} : ${d.title} — photo coupée en haut`); continue; }
          const forme = (() => { try { return pointAttache(propre); } catch { return {}; } })();
          if (/sneakers/.test(d.category)) { forme.vue = typeDeVue(propre); if (forme.vue === "dessus") continue; }
          const photo = `choisie-${i}-${j}.png`;
          fs.writeFileSync(path.join(OUT, "produits", photo), propre);
          const trouve = { ...fiche(d), verif: d.verif || null, tailles: (d.sizes || []).length, listeTailles: d.sizes || [], page: live.detail, photo: { fichier: photo, forme } };
          console.log(`   📷 ${role} : ${d.title} — ${d.sale_price} € (${live.detail}), photo ${photo}`);
          if (o.tousCandidats) { (rapport.offres[i].candidats ||= []).push(trouve); continue; }   // comparaison : on les garde tous
          rapport.offres[i].choisie = trouve;
          break;
        } catch (e) { console.log(`   ⏭️  ${role} : ${d.title} — photo refusée (${e.message.slice(0, 120)})`); }
      }
      if (!rapport.offres[i].choisie && !rapport.offres[i].candidats?.length) rapport.alertes.push(`${role} : aucun candidat valable`);
      continue;
    }
    const d = parId.get(o.id);
    if (!d) continue;
    fs.mkdirSync(path.join(OUT, "produits"), { recursive: true });
    let fait = false, motif = "";
    for (let essai = 1; essai <= 3 && !fait; essai++) {   // le premier appel télécharge le modèle de détourage : on réessaie
      try {
        const { buf } = await fetchStudioImage(d.image_url);
        let propre = buf;
        try { propre = trimToContent(clearBorder(buf)); } catch {}
        const forme = (() => { try { return pointAttache(propre); } catch { return {}; } })();
        if (/sneakers/.test(d.category)) forme.vue = typeDeVue(propre);
        const photo = `choisie-${i}.png`;
        fs.writeFileSync(path.join(OUT, "produits", photo), propre);
        rapport.offres[i].photo = { fichier: photo, forme, coupeEnHaut: coupeEnHaut(buf), image: d.image_url };
        console.log(`   📷 ${role} : photo détourée (${photo})`);
        fait = true;
      } catch (e) { motif = e.message; }
    }
    if (!fait) {
      rapport.alertes.push(`${role} : photo refusée (${motif})`);
      try { fs.writeFileSync(path.join(OUT, "produits", `brute-${i}.png`), await fetchStudioRaw(d.image_url)); } catch {}
    }
  }
  if (sel.vitrine === false) {   // contrôle des offres et photos seulement (vitrine déjà choisie)
    fs.writeFileSync(path.join(OUT, "controle.json"), JSON.stringify(rapport, null, 2));
    for (const a of rapport.alertes) console.log(`   ⚠️  ${a}`);
    return;
  }
  // Vitrine du jour : mêmes règles qu'avant, offres disponibles sur la page, identifiants gardés pour les contrôles suivants
  const dejaVus = [...roles.map(([, o]) => o.id), ...rapport.remplacements.map((r) => r.id)];
  rapport.vitrine = await choisirMontage(dejaVus, true);
  fs.mkdirSync(path.join(OUT, "produits"), { recursive: true });
  for (const it of rapport.vitrine) fs.copyFileSync(path.join(root, "public", it.src), path.join(OUT, "produits", path.basename(it.src)));
  const { nbOffres, nbBoutiques, remiseMax } = await chiffresSite();
  rapport.chiffres = { nbOffres, nbBoutiques, remiseMaxSite: remiseMax, remiseMaxVitrine: Math.max(0, ...rapport.vitrine.map((it) => it.remise)) };
  fs.writeFileSync(path.join(OUT, "controle.json"), JSON.stringify(rapport, null, 2));
  console.log(`📋 contrôle : ${rapport.offres.filter((r) => r.statut === "ok").length}/${rapport.offres.length} offres conformes, ${rapport.remplacements.length} remplacement(s), vitrine de ${rapport.vitrine.length} articles`);
  for (const a of rapport.alertes) console.log(`   ⚠️  ${a}`);
}

async function fabriquerAvecVoix() {
  const FPSV = 30, LEAD = 0.2, TAIL = 0.3;
  const CONSIGNE = "Voix off d'une publicité TikTok pour les soldes, en français. Ton enthousiaste, énergique et rythmé, débit plutôt rapide, "
    + "comme un créateur de contenu qui annonce des bons plans à ses abonnés, sans crier. Lis uniquement la phrase suivante :\n";
  // Chiffres affichés : ceux du site au moment de la fabrication (même code que le site, voir chiffresSite).
  const { nbOffres, nbBoutiques, remiseMax: remiseSite } = await chiffresSite();
  const hero = 0;
  const A = offreAccroche;
  const nomA = nomParle(A).n;
  const ancien = A.originalPrice >= 20 ? `${Math.round(A.originalPrice)} euros` : prixParle(A.originalPrice);

  console.log("🎞️  Passage « Et ce n'est pas tout »…");
  const montage = TEST ? [] : await choisirMontage([...retenues, offreAccroche].map((d) => d.id));

  // Texte de la voix, une phrase par scène.
  const milliers = Math.floor(nbOffres / 1000) * 1000;
  const lignes = [
    // Accroche : l'offre forte dite dès la première phrase (prix à l'image avant 2 s).
    // Avant le 6 janvier : l'attente, et une promo d'aujourd'hui (pas un prix soldé promis) ; pendant : l'immédiateté.
    { id: "accroche", texte: MODE === "pendant"
      ? `Les soldes sont ouvertes ! ${nomA.charAt(0).toUpperCase() + nomA.slice(1)} à ${prixParle(A.salePrice)} au lieu de ${ancien} !`
      : `Les soldes arrivent ! En attendant, ${nomA} est déjà à ${prixParle(A.salePrice)} !`, min: 108 },
    ...retenues.map((d, i) => { const ph = phraseOffre(d, i); return { id: `o${i + 1}`, texte: ph.texte, repere: ph.repere, min: MODE === "pendant" ? 100 : 108 }; }),
    { id: "montage", texte: `Et plus de ${milliers.toLocaleString("fr-FR").replace(/\u202f/g, " ")} promos sur Gold Deals Club, dans ${nbBoutiques} boutiques, actualisées chaque nuit !`, min: 140, tail: 0.1 },
    // Fin enchaînée sans blanc après « actualisées chaque nuit » (Goldy, 26/12 : « une sorte de coupure »).
    { id: "fin", texte: MODE === "pendant" ? "On déniche, vous cliquez : découvrez les offres maintenant, lien en bio !"
      : "On déniche, vous cliquez : activez votre alerte soldes, lien en bio !", min: 138, lead: 0.05, tail: 1.3 },
  ].filter((l) => !TEST || l.id === "accroche" || l.id === "o1");
  if (!IMAGES && !SANS_VOIX && !process.env.GEMINI_API_KEY) throw new Error("GEMINI_API_KEY manquant : la voix de la vidéo de présentation est la voix Gemini");
  const dossierVoix = path.join(OUT, "voix");
  fs.mkdirSync(dossierVoix, { recursive: true });
  const scenes = [];
  // Durées types (sans voix) : accroche 3,6 s ; offre 3,7 s (prix à 0,9 s) ; vitrine 4,7 s ; fin 4,6 s.
  if (IMAGES || SANS_VOIX) for (const l of lignes) scenes.push(l.id === "accroche" ? { id: l.id, frames: 108, prix: 36 } : l.id === "montage" ? { id: l.id, frames: 140 }
    : l.id === "fin" ? { id: l.id, frames: 138 } : { id: l.id, frames: 112, prix: 26 });
  for (const l of IMAGES || SANS_VOIX ? [] : lignes) {
    const wav = path.join(dossierVoix, `${l.id}.wav`);
    // Cache des prises (branche video-concept, dossier voix-cache) : une phrase déjà dite avec la
    // même voix n'est pas redemandée à Gemini, ce qui ménage le quota gratuit du jour.
    const cle = createHash("sha1").update(`${process.env.GEMINI_VOICE || "Puck"}|${CONSIGNE}|${l.texte}`).digest("hex").slice(0, 16);
    const enCache = CACHE_VOIX ? path.join(CACHE_VOIX, `${cle}.wav`) : null;
    if (enCache && fs.existsSync(enCache)) { fs.copyFileSync(enCache, wav); console.log(`   ♻️  ${l.id} : prise déjà enregistrée`); }
    else {
      await geminiSpeak(l.texte, wav, CONSIGNE);
      if (enCache) { fs.mkdirSync(CACHE_VOIX, { recursive: true }); fs.copyFileSync(wav, enCache); }
    }
    // Débit un peu plus vif (+10 %, sans changer la hauteur de la voix) : vidéo d'environ 30 s.
    const vif = wav.replace(/\.wav$/, "-vif.wav");
    execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-i", wav, "-af", "atempo=1.1", vif]);
    l.duree = ffDuration(vif);
    l.wav = vif;
    const sc = { id: l.id, frames: Math.max(l.min, Math.ceil(((l.lead ?? LEAD) + l.duree + (l.tail ?? TAIL)) * FPSV)) };
    // Prix soldé : tôt (entre 0,7 et 1 s), calé sur le moment où la voix le dit ; offre complète ≥ 2,2 s ensuite.
    if (l.repere !== undefined) { sc.prix = Math.min(30, Math.max(22, Math.round((LEAD + l.duree * l.repere) * FPSV) - 2)); sc.frames = Math.max(sc.frames, sc.prix + 76); }
    if (l.id === "accroche") sc.prix = 36;
    scenes.push(sc);
    console.log(`🎙️  ${l.id} ${l.duree.toFixed(2)} s — « ${l.texte} »`);
  }
  fs.writeFileSync(path.join(OUT, "voix-off.txt"), `Voix : Gemini (${process.env.GEMINI_VOICE || "Puck"})\n` + lignes.map((l) => `${l.id} : ${l.texte}`).join("\n") + "\n");

  // « jusqu'à −X % » : la plus forte remise réelle du catalogue du jour, sous le seuil de 70 % au-delà duquel
  // une remise est jugée douteuse tant que le prix de départ n'est pas confirmé
  const remiseMax = remiseSite || undefined;
  const props = { mode: MODE, deals: retenues, hero, accroche: offreAccroche, joursAvant: MODE === "avant" ? JOURS_AVANT : undefined, montage, nbBoutiques, nbOffres, remiseMax, scenes };
  console.log("🎬 Préparation du rendu…");
  const bundled = await bundle({ entryPoint: path.join(root, "src/index.ts"), webpackOverride: (c) => c });
  const browser = await openBrowser("chrome", {
    browserExecutable: process.env.PUPPETEER_EXECUTABLE_PATH || "/usr/bin/google-chrome",
    chromiumOptions: { args: ["--no-sandbox", "--disable-gpu", "--disable-dev-shm-usage"] },
  });
  const composition = await selectComposition({ serveUrl: bundled, id: COMPO, puppeteerInstance: browser, inputProps: props });

  // Début de chaque scène (images).
  const debuts = [];
  scenes.reduce((t, s) => { debuts.push(t); return t + s.frames; }, 0);
  const reperes = IMAGES
    ? scenes.flatMap((s, i) => (s.id === "accroche" ? [debuts[i] + 60, debuts[i] + s.frames - 14] : s.id === "montage" ? [debuts[i] + 72, debuts[i] + s.frames - 14]
      : s.id === "fin" ? [debuts[i] + s.frames - 4] : [debuts[i] + s.prix + 12]))
    : scenes.map((s, i) => debuts[i] + (s.prix !== undefined ? Math.min(s.frames - 2, s.prix + 14) : Math.round(s.frames * 0.7)));
  const decoupage = scenes.map((s, i) => ({ id: s.id, debut: +(debuts[i] / FPSV).toFixed(2), fin: +((debuts[i] + s.frames) / FPSV).toFixed(2), prix: s.prix !== undefined ? +((debuts[i] + s.prix + 5) / FPSV).toFixed(2) : null }));
  const planche = path.join(OUT, "planche");
  fs.mkdirSync(planche, { recursive: true });
  for (const [i, f] of reperes.entries()) {
    await renderStill({ composition, serveUrl: bundled, output: path.join(planche, `${String(i).padStart(2, "0")}.png`), frame: f,
      puppeteerInstance: browser, inputProps: props, imageFormat: "png" });
  }
  execFileSync("ffmpeg", ["-v", "error", "-y", "-i", path.join(planche, "%02d.png"),
    "-vf", `scale=432:768,tile=${reperes.length}x1:padding=8:color=white`, "-q:v", "3", path.join(OUT, "planche.jpg")]);
  console.log("🖼️  planche.jpg");
  if (IMAGES) {
    for (const [i, f] of reperes.entries()) {
      const s = scenes[debuts.filter((d) => d <= f).length - 1];
      execFileSync("ffmpeg", ["-v", "error", "-y", "-i", path.join(planche, `${String(i).padStart(2, "0")}.png`), "-q:v", "2",
        path.join(OUT, `image-${String(i + 1).padStart(2, "0")}-${s.id}-${(f / FPSV).toFixed(1).replace(".", "s")}.jpg`)]);
    }
    fs.writeFileSync(path.join(OUT, "decoupage.json"), JSON.stringify({ mode: MODE, total: +(debuts.at(-1) / FPSV + scenes.at(-1).frames / FPSV).toFixed(2), scenes: decoupage, voix: lignes.map((l) => ({ id: l.id, texte: l.texte })) }, null, 2));
    // photos détourées des offres et de la vitrine : la bibliothèque de la campagne s'en sert pour les maquettes
    fs.mkdirSync(path.join(OUT, "produits"), { recursive: true });
    for (const f of fs.readdirSync(path.join(root, "public/concept")).filter((n) => /^(offre|montage)-\d+\.png$/.test(n))) fs.copyFileSync(path.join(root, "public/concept", f), path.join(OUT, "produits", f));
    fs.writeFileSync(path.join(OUT, "offres.json"), JSON.stringify({ mode: MODE, format: FORMAT, images: true, fabriquee: new Date().toISOString(), accroche: offreAccroche, retenues, montage, nbOffres, nbBoutiques, remiseMax, scenes }, null, 2));
    console.log(`✅ ${scenes.length} images fixes (aucune voix, aucune vidéo)`);
    await browser.close({ silent: true }).catch(() => {});
    process.exit(0);
  }
  // Couverture des réseaux (Goldy : uniquement des vidéos avec une couverture personnalisée) :
  // l'accroche, titre et pastille de remise posés.
  await renderStill({ composition, serveUrl: bundled, output: path.join(OUT, `${PREFIXE}-${MODE}.cover.jpg`), frame: Math.min(scenes[0].frames - 1, 40),
    puppeteerInstance: browser, inputProps: props, imageFormat: "jpeg", jpegQuality: 90 });

  const muette = path.join(OUT, "soldes-muette.mp4");
  // Avancement affiché (un rendu bloqué se voit dans le journal) ; une image qui ne charge pas fait échouer vite.
  let palier = -1;
  await renderMedia({ composition, serveUrl: bundled, codec: "h264", crf: 18, outputLocation: muette, puppeteerInstance: browser,
    inputProps: props, muted: true, concurrency: 2, timeoutInMilliseconds: 60000,
    onProgress: ({ progress }) => { const p = Math.floor(progress * 10); if (p > palier) { palier = p; console.log(`   rendu ${p * 10} %`); } } });
  await browser.close({ silent: true });
  console.log("🎞️  vidéo rendue");

  // ── Son : voix, musique de la vidéo de présentation baissée sous la voix, « whoosh » et « ding » ──
  const total = composition.durationInFrames / FPSV;
  const audio = path.join(root, "public/audio");
  const voixWav = path.join(OUT, "voix-off.wav");
  if (SANS_VOIX) {
    // Pas de voix : piste silencieuse (la musique n'est donc pas baissée).
    execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-f", "lavfi", "-i", `anullsrc=r=44100:cl=stereo`, "-t", total.toFixed(2), voixWav]);
  } else {
    const ins = [], parts = [];
    lignes.forEach((l, i) => {
      ins.push("-i", l.wav);
      const ms = Math.round((debuts[i] / FPSV + (l.lead ?? LEAD)) * 1000);
      parts.push(`[${i}:a]aresample=44100,adelay=${ms}:all=1[l${i}]`);
    });
    parts.push(`${lignes.map((_, i) => `[l${i}]`).join("")}amix=inputs=${lignes.length}:normalize=0,apad=whole_dur=${total},atrim=0:${total},loudnorm=I=-15:TP=-1.5:LRA=7,aformat=channel_layouts=stereo[v]`);
    execFileSync("ffmpeg", ["-y", "-loglevel", "error", ...ins, "-filter_complex", parts.join(";"), "-map", "[v]", "-ar", "44100", voixWav]);
  }
  const musique = arg("music") && fs.existsSync(arg("music")) ? { file: arg("music"), start: Number(arg("music-start", "2.2")), nom: path.basename(arg("music")) }
    : { file: path.join(audio, "lofi-bg.mp3"), start: 9.3, nom: "lofi du projet (musique de la présentation absente)" };
  console.log(`🎵 Musique : ${musique.nom}`);
  const coupes = debuts.slice(1).map((f) => f / FPSV);
  const prix = scenes.map((s, i) => (s.prix !== undefined ? (debuts[i] + s.prix + 5) / FPSV : null)).filter((x) => x !== null);
  const ins = ["-i", muette, "-i", musique.file, "-i", voixWav];
  const parts = [
    `[1:a]aformat=channel_layouts=stereo,atrim=${musique.start}:${(musique.start + total).toFixed(2)},asetpts=PTS-STARTPTS,loudnorm=I=-20:TP=-2:LRA=11,aresample=44100,afade=t=in:st=0:d=0.3,afade=t=out:st=${(total - 1.8).toFixed(2)}:d=1.8[m0]`,
    `[2:a]asplit=2[v][vk]`,
    `[m0][vk]sidechaincompress=threshold=0.04:ratio=3:attack=20:release=500:knee=4[m]`,
  ];
  const labels = ["[m]", "[v]"];
  let n = 3;
  for (const t of coupes) {
    ins.push("-i", path.join(audio, "whoosh.mp3"));
    parts.push(`[${n}:a]aresample=44100,aformat=channel_layouts=stereo,volume=0.22,adelay=${Math.max(0, Math.round((t - 0.12) * 1000))}:all=1[x${n}]`);
    labels.push(`[x${n}]`); n++;
  }
  for (const t of prix) {
    ins.push("-i", path.join(audio, "ding.mp3"));
    parts.push(`[${n}:a]aresample=44100,aformat=channel_layouts=stereo,volume=0.3,adelay=${Math.round(t * 1000)}:all=1[x${n}]`);
    labels.push(`[x${n}]`); n++;
  }
  parts.push(`${labels.join("")}amix=inputs=${labels.length}:normalize=0:duration=first,alimiter=limit=0.95,loudnorm=I=-14:TP=-1.5:LRA=9[a]`);
  const finale = path.join(OUT, `${PREFIXE}-${MODE}.mp4`);
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", ...ins, "-filter_complex", parts.join(";"), "-map", "0:v", "-map", "[a]",
    "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-t", total.toFixed(2), "-movflags", "+faststart", finale]);
  fs.rmSync(muette);
  fs.writeFileSync(finale.replace(/\.mp4$/, ".txt"), legende(retenues, MODE));
  fs.writeFileSync(path.join(OUT, "offres.json"), JSON.stringify({ mode: MODE, format: FORMAT, fabriquee: new Date().toISOString(), retenues, montage, scenes, audit }, null, 2));
  console.log(`✅ ${finale} (${total.toFixed(1)} s, ${ffDuration(finale).toFixed(1)} s)`);
}

const props = {
  mode: MODE,
  deals: retenues,
  logos: MUR.map((m) => { const b = BOUTIQUES.find((x) => x[0] === m); return b ? logo(b[2], b[3]) : null; }).filter(Boolean),
  nbBoutiques: new Set(tous.map((d) => d.merchant)).size,
  nbOffres: tous.length,
};
fs.writeFileSync(path.join(OUT, "offres.json"), JSON.stringify({ mode: MODE, fabriquee: new Date().toISOString(), retenues, audit }, null, 2));
if (CONTROLE) {
  await controleCampagne();
  process.exit(0);
}
if (FORMAT === "voix" || FORMAT === "vintage") {
  await fabriquerAvecVoix();
  process.exit(0);
}

// ── 3. Rendu : planche de validation puis vidéo ───────────────────
console.log("🎬 Préparation du rendu…");
const bundled = await bundle({ entryPoint: path.join(root, "src/index.ts"), webpackOverride: (c) => c });
const browser = await openBrowser("chrome", {
  browserExecutable: process.env.PUPPETEER_EXECUTABLE_PATH || "/usr/bin/google-chrome",
  chromiumOptions: { args: ["--no-sandbox", "--disable-gpu", "--disable-dev-shm-usage"] },
});
const composition = await selectComposition({ serveUrl: bundled, id: "concept-soldes", puppeteerInstance: browser, inputProps: props });

const debutOffres = CONCEPT.hook + CONCEPT.concept;
const reperes = [60, CONCEPT.hook + 80, ...retenues.map((_, i) => debutOffres + i * CONCEPT.deal + 60),
  debutOffres + NB * CONCEPT.deal + 70, composition.durationInFrames - 20];
const planche = path.join(OUT, "planche");
fs.mkdirSync(planche, { recursive: true });
for (const [i, f] of reperes.entries()) {
  await renderStill({ composition, serveUrl: bundled, output: path.join(planche, `${String(i).padStart(2, "0")}.png`), frame: f,
    puppeteerInstance: browser, inputProps: props, imageFormat: "png" });
}
execFileSync("ffmpeg", ["-v", "error", "-y", "-i", path.join(planche, "%02d.png"),
  "-vf", `scale=432:768,tile=${reperes.length}x1:padding=8:color=white`, "-q:v", "3", path.join(OUT, "planche.jpg")]);
console.log("🖼️  planche.jpg");

const muette = path.join(OUT, "concept-muette.mp4");
await renderMedia({ composition, serveUrl: bundled, codec: "h264", crf: 18, outputLocation: muette, puppeteerInstance: browser,
  inputProps: props, muted: true, concurrency: 2,
  onProgress: ({ progress }) => { if (Math.round(progress * 100) % 20 === 0) process.stdout.write(`\r${Math.round(progress * 100)} %`); } });
await browser.close({ silent: true });
console.log("\n🎞️  vidéo rendue");

// ── 4. Son : la musique des vidéos du jour (passage rythmé), un souffle à chaque scène ──
const audio = path.join(root, "public/audio");
const duree = composition.durationInFrames / FPS;
const coupes = [CONCEPT.hook, debutOffres, ...retenues.map((_, i) => debutOffres + (i + 1) * CONCEPT.deal),
  debutOffres + NB * CONCEPT.deal + CONCEPT.trust].map((f) => f / FPS);
const ms = (t) => Math.max(0, Math.round(t * 1000 - 120));
const DEBUT_MUSIQUE = 9.3; // même passage que les vidéos du jour (scripts/lib/audio-mix.mjs)
const entrees = ["-i", muette, "-i", path.join(audio, "lofi-bg.mp3"), ...coupes.flatMap(() => ["-i", path.join(audio, "whoosh.mp3")])];
const filtre = [
  `[1:a]atrim=${DEBUT_MUSIQUE}:${(DEBUT_MUSIQUE + duree).toFixed(2)},asetpts=PTS-STARTPTS,volume=0.6,afade=t=in:st=0:d=0.4,afade=t=out:st=${(duree - 2.2).toFixed(2)}:d=2.2[m]`,
  ...coupes.map((t, i) => `[${i + 2}:a]atrim=0:1.0,asetpts=PTS-STARTPTS,lowpass=f=3000,volume=0.3,adelay=${ms(t)}|${ms(t)}[w${i}]`),
  `[m]${coupes.map((_, i) => `[w${i}]`).join("")}amix=inputs=${1 + coupes.length}:duration=first:normalize=0,volume=1.6,loudnorm=I=-14:TP=-1:LRA=11[a]`,
].join(";");
const finale = path.join(OUT, `concept-soldes-${MODE}.mp4`);
execFileSync("ffmpeg", ["-v", "error", "-y", ...entrees, "-filter_complex", filtre, "-map", "0:v", "-map", "[a]",
  "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-t", duree.toFixed(2), "-movflags", "+faststart", finale]);
fs.rmSync(muette);
console.log(`✅ ${finale} (${duree.toFixed(1)} s)`);

