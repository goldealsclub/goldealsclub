import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/hooks/use-toast";
import { Loader2, Download, Copy, RefreshCw, ArrowLeft, Sparkles, Share2, Cloud, History, Pencil, Check } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import VideoHistory from "@/components/admin/VideoHistory";
import { StylePreview } from "@/components/admin/StylePreview";
import {
  VIDEO_COLORS,
  VIDEO_SHADOWS,
  VIDEO_RADII,
  VIDEO_TYPO,
  VIDEO_FONT_PRELOAD,
  VIDEO_BADGE,
  applyShadow,
  clearShadow,
  sampleAreaLuminance,
  pickBadgeContrast,
  getBadgeSampleRect,
} from "@/lib/video-tokens";

import brandNikeUrl from "@/assets/brand-nike.svg";
import brandAdidasUrl from "@/assets/brand-adidas.svg";
import brandJdUrl from "@/assets/brand-jdsports.png";
import { chargerPolicesAdmin } from "@/lib/polices-admin";
// Inter et Playfair (rendu des vidéos) : chargées ici seulement, plus pour tout le site.
void chargerPolicesAdmin();
// Logos partenaires servis depuis /public — URLs absolues.
const snipesLogoUrl = "/partners/snipes-logo.png";
const kappaLogoUrl = "/partners/kappa-logo.png";

// ─── SYSTÈME DE LOGOS DE MARQUE ───────────────────────────────
// Sources, dans l'ordre :
//   1) assets locaux (HD, dispos hors-ligne)
//   2) Clearbit Logo API (CDN, gratuit, sans clé) via domaine connu ou deviné
//   3) fallback monogramme dessiné sur canvas
//
// La clé est normalisée (lowercase, sans accents/ponctuation/suffixes).

const LOCAL_BRAND_LOGOS: Record<string, string> = {
  nike: brandNikeUrl,
  adidas: brandAdidasUrl,
  jdsports: brandJdUrl,
  snipes: snipesLogoUrl,
  kappa: kappaLogoUrl,
};

// Domaines officiels pour Clearbit (https://logo.clearbit.com/<domain>)
// Couvre les marques streetwear/sport les plus fréquentes dans le catalogue.
const BRAND_DOMAINS: Record<string, string> = {
  nike: "nike.com",
  adidas: "adidas.com",
  jdsports: "jdsports.fr",
  snipes: "snipes.com",
  kappa: "kappa.com",
  puma: "puma.com",
  newbalance: "newbalance.com",
  reebok: "reebok.com",
  asics: "asics.com",
  converse: "converse.com",
  vans: "vans.com",
  fila: "fila.com",
  champion: "champion.com",
  tommyhilfiger: "tommy.com",
  tommy: "tommy.com",
  calvinklein: "calvinklein.com",
  lacoste: "lacoste.com",
  levis: "levi.com",
  carhartt: "carhartt.com",
  carharttwip: "carhartt-wip.com",
  thenorthface: "thenorthface.com",
  northface: "thenorthface.com",
  timberland: "timberland.com",
  dickies: "dickies.com",
  ellesse: "ellesse.com",
  umbro: "umbro.com",
  diadora: "diadora.com",
  hummel: "hummel.net",
  oakley: "oakley.com",
  rayban: "ray-ban.com",
  underarmour: "underarmour.com",
  hokaoneone: "hoka.com",
  hoka: "hoka.com",
  oncloud: "on-running.com",
  on: "on-running.com",
  saucony: "saucony.com",
  mizuno: "mizuno.com",
  salomon: "salomon.com",
  arcteryx: "arcteryx.com",
  patagonia: "patagonia.com",
  columbia: "columbia.com",
  helly: "hellyhansen.com",
  hellyhansen: "hellyhansen.com",
  stussy: "stussy.com",
  obey: "obeyclothing.com",
  vanssurf: "vans.com",
  guess: "guess.eu",
  hugoboss: "hugoboss.com",
  hugo: "hugoboss.com",
  boss: "hugoboss.com",
  diesel: "diesel.com",
  napapijri: "napapijri.com",
  ellessehe: "ellesse.com",
  fred: "fredperry.com",
  fredperry: "fredperry.com",
  stoneisland: "stoneisland.com",
  cp: "cpcompany.com",
  cpcompany: "cpcompany.com",
  moncler: "moncler.com",
  nb: "newbalance.com",
};

// Normalise un nom de marque vers une clé canonique :
// "JD Sports" → "jdsports", "Carhartt WIP" → "carharttwip", "The North Face" → "thenorthface"
function normalizeBrandKey(brand: string): string {
  return (brand || "")
    .toLowerCase()
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "") // accents
    .replace(/['’`.]/g, "")
    .replace(/[^a-z0-9]+/g, "")
    .trim();
}

// Initiales pour le monogramme : "JD Sports" → "JD", "Nike" → "N", "The North Face" → "TNF"
function brandInitials(brand: string): string {
  const words = (brand || "")
    .replace(/['’`.]/g, "")
    .split(/\s+/)
    .filter(Boolean)
    .filter((w) => !/^(the|le|la|les|of|de|du|des)$/i.test(w));
  if (words.length === 0) return "?";
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return words.slice(0, 3).map((w) => w[0]).join("").toUpperCase();
}

// Cache de logos déjà rendus en silhouette noire (look monochrome / intemporel)
const brandLogoCache = new Map<string, HTMLCanvasElement | null>();

function loadLogoImage(url: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.decoding = "async";
    img.onload = async () => {
      if (img.naturalWidth <= 0) return resolve(null);
      try { await img.decode(); } catch {}
      resolve(img);
    };
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

// Repeint un logo couleur en silhouette 100% noire en utilisant son alpha
// → tous les logos affichés à l'écran ont le MÊME look minimal noir,
//   peu importe leur âge / palette d'origine.
function blackifyLogo(img: HTMLImageElement): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = img.naturalWidth;
  c.height = img.naturalHeight;
  const cx = c.getContext("2d");
  if (!cx) return c;
  // 1) Dessine l'image normalement
  cx.drawImage(img, 0, 0);
  // 2) Repeint en noir uniquement les pixels opaques (source-in conserve l'alpha)
  cx.globalCompositeOperation = "source-in";
  cx.fillStyle = "#000000";
  cx.fillRect(0, 0, c.width, c.height);
  cx.globalCompositeOperation = "source-over";
  return c;
}

export async function getBrandLogo(brand: string): Promise<HTMLCanvasElement | null> {
  const key = normalizeBrandKey(brand);
  if (!key) return null;
  if (brandLogoCache.has(key)) return brandLogoCache.get(key)!;

  // 1) Asset local HD
  const local = LOCAL_BRAND_LOGOS[key];
  if (local) {
    const img = await loadLogoImage(local);
    if (img) {
      const silhouette = blackifyLogo(img);
      brandLogoCache.set(key, silhouette);
      return silhouette;
    }
  }

  // 2) Clearbit CDN — domaine connu OU deviné (key + .com)
  const domain = BRAND_DOMAINS[key] || `${key}.com`;
  const cdn = `https://logo.clearbit.com/${domain}?size=512`;
  const cdnImg = await loadLogoImage(cdn);
  const result = cdnImg ? blackifyLogo(cdnImg) : null;
  brandLogoCache.set(key, result); // mémorise null aussi → pas de re-tentative
  return result;
}



export type Deal = {
  id: string;
  title: string;
  brand: string;
  merchant: string;
  sale_price: number | null;
  original_price: number | null;
  discount_percent: number | null;
  currency: string;
  image_url: string;
  url: string;
};


export type Selection = {
  type: "selection";
  category: string;
  label: string;
  deals: Deal[];
};

export type Brief = {
  brief_date: string;
  focus_brand: string;
  deals: Selection[];
  caption: string;
  hashtags: string;
};

export const W = 1080;
export const H = 1920;
export const FPS = 60;              // 60 fps → mouvement perçu parfaitement fluide (mobile)
export const MAX_TOTAL_SEC = 60;    // plafond global 60 s (Reels / Stories)
export const PER_DEAL_SEC = 4.2;    // produit affiché 4.2s — laisse respirer + crossfade ample
export const INTRO = 2.2;
export const OUTRO = 2.6;

// ─── PRESETS DE FOND ───
export type BgPreset = "paper" | "zara" | "charcoal" | "ivoire" | "adidas" | "nike";

type Palette = {
  bgTop: string;
  bgMid: string;
  bgBot: string;
  ink: string;        // texte principal (anciennement IVOIRE)
  inkSoft: string;    // texte secondaire (rgba string)
  accent: string;     // accent / filets (anciennement GOLD)
  taupe: string;      // gris neutre intermédiaire
  haloInner: string;  // halo lumineux derrière le produit (rgba)
  haloMid: string;
  vignette: string;   // teinte de la vignette périphérique (rgba)
  grainOnDark: boolean; // true → grain blanc dominant, false → grain noir dominant
};

export const BG_PRESETS: Record<BgPreset, Palette> = {
  // ── Paper & Ink éditorial (par défaut) ── off-white, encre, hairlines
  paper: {
    bgTop: "#f5f3ee",
    bgMid: "#efece5",
    bgBot: "#e8e4dd",
    ink: "#0d0d0d",
    inkSoft: "rgba(13,13,13,0.55)",
    accent: "#2d2d2d",
    taupe: "#7a756c",
    haloInner: "rgba(255,253,247,0.45)",
    haloMid: "rgba(255,253,247,0.05)",
    vignette: "rgba(45,45,45,0.08)",
    grainOnDark: false,
  },
  // Studio gris clair façon ZARA — minimal, lumineux
  zara: {
    bgTop: "#e6e3de",
    bgMid: "#d8d4cd",
    bgBot: "#c7c2ba",
    ink: "#0a0a0a",
    inkSoft: "rgba(20,20,20,0.5)",
    accent: "#1a1a1a",
    taupe: "#5a5650",
    haloInner: "rgba(255,255,255,0.35)",
    haloMid: "rgba(255,255,255,0.08)",
    vignette: "rgba(0,0,0,0.12)",
    grainOnDark: false,
  },
  // Charcoal nuit — éditorial sombre avec or chaud
  charcoal: {
    bgTop: "#1a1a1d",
    bgMid: "#121214",
    bgBot: "#070708",
    ink: "#f5f1ea",
    inkSoft: "rgba(245,241,234,0.55)",
    accent: "#c9a876",
    taupe: "#8a8278",
    haloInner: "rgba(201,168,118,0.18)",
    haloMid: "rgba(201,168,118,0.06)",
    vignette: "rgba(0,0,0,0.55)",
    grainOnDark: true,
  },
  // Ivoire premium — fond crème chaud, accents bronze
  ivoire: {
    bgTop: "#f3ece1",
    bgMid: "#ece2d2",
    bgBot: "#d9ccb6",
    ink: "#1d1a14",
    inkSoft: "rgba(29,26,20,0.55)",
    accent: "#8a6a3c",
    taupe: "#7a6f5a",
    haloInner: "rgba(255,250,240,0.4)",
    haloMid: "rgba(255,250,240,0.08)",
    vignette: "rgba(60,40,15,0.18)",
    grainOnDark: false,
  },
  // ── Adidas — geometric & graphic ── ivoire chaud, encre profonde, accent ink
  adidas: {
    bgTop: "#f4f1ea",
    bgMid: "#ebe6da",
    bgBot: "#e3ddd1",
    ink: "#0a0a0a",
    inkSoft: "rgba(10,10,10,0.55)",
    accent: "#0a0a0a",
    taupe: "#6a655c",
    haloInner: "rgba(255,253,247,0.4)",
    haloMid: "rgba(255,253,247,0.05)",
    vignette: "rgba(10,10,10,0.10)",
    grainOnDark: false,
  },
  // ── Nike — athletic & kinetic ── ivoire chaud + accent orange Nike
  nike: {
    bgTop: "#f4f1ea",
    bgMid: "#ebe6da",
    bgBot: "#e3ddd1",
    ink: "#0a0a0a",
    inkSoft: "rgba(10,10,10,0.55)",
    accent: "#fa5400",
    taupe: "#6a655c",
    haloInner: "rgba(255,247,240,0.45)",
    haloMid: "rgba(250,84,0,0.05)",
    vignette: "rgba(10,10,10,0.10)",
    grainOnDark: false,
  },
};

/**
 * Réglages éditables d'un style (table `video_style_settings`).
 * Quand ils sont fournis, ils surchargent la palette et la typographie
 * du preset correspondant — aucune modification de code nécessaire.
 */
export type StyleSettings = {
  style_id: string;
  label?: string;
  bg_top: string;
  bg_mid: string;
  bg_bot: string;
  ink: string;
  ink_soft: string;
  accent: string;
  taupe: string;
  display_font: string;
  body_font: string;
  title_font_size: number;
  title_uppercase: boolean;
  eyebrow_label: string;
  price_font_size: number;
  price_label: string;
  show_strikethrough: boolean;
  show_discount_chip: boolean;
};

let activeStyleCfg: StyleSettings | null = null;

// Theme actif — réassigné via applyBgPreset() avant chaque rendu
let activePalette: Palette = BG_PRESETS.paper;
let activePresetName: BgPreset = "paper";
let NOIR = "#0a0a0a";
let NOIR_SOFT = "#1a1a1a";
let CHARCOAL_TOP = activePalette.bgTop;
let CHARCOAL_MID = activePalette.bgMid;
let CHARCOAL_BOT = activePalette.bgBot;
let IVOIRE = activePalette.ink;
let TAUPE = activePalette.taupe;
let GOLD = activePalette.accent;
let GOLD_DEEP = activePalette.accent;

export function applyBgPreset(preset: BgPreset, settings?: StyleSettings | null) {
  activeStyleCfg = settings ?? null;
  activePalette = settings
    ? {
        ...BG_PRESETS[preset],
        bgTop: settings.bg_top,
        bgMid: settings.bg_mid,
        bgBot: settings.bg_bot,
        ink: settings.ink,
        inkSoft: settings.ink_soft,
        accent: settings.accent,
        taupe: settings.taupe,
      }
    : BG_PRESETS[preset];
  activePresetName = preset;

  CHARCOAL_TOP = activePalette.bgTop;
  CHARCOAL_MID = activePalette.bgMid;
  CHARCOAL_BOT = activePalette.bgBot;
  IVOIRE = activePalette.ink;
  TAUPE = activePalette.taupe;
  GOLD = activePalette.accent;
  GOLD_DEEP = activePalette.accent;
}

const PROXY_BASE = `https://wyfqswrhlupauvwutlla.supabase.co/functions/v1/image-proxy`;
const proxify = (src: string) => `${PROXY_BASE}?url=${encodeURIComponent(src)}`;

// Filtre qualité : rejette les images trop petites (thumbnails moches)
const MIN_IMG_DIM = 500;
export async function loadImage(src: string): Promise<HTMLImageElement | null> {
  const tryLoad = (url: string) =>
    new Promise<HTMLImageElement | null>((resolve) => {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.decoding = "async";
      img.onload = async () => {
        if (img.naturalWidth <= 0) return resolve(null);
        const minDim = Math.min(img.naturalWidth, img.naturalHeight);
        if (minDim < MIN_IMG_DIM) return resolve(null);
        // Décode explicitement → évite le coût au 1er draw (= saccade au début du deal)
        try { await img.decode(); } catch {}
        resolve(img);
      };
      img.onerror = () => resolve(null);
      img.src = url;
    });
  const viaProxy = await tryLoad(proxify(src));
  if (viaProxy) return viaProxy;
  return tryLoad(src);
}

const clamp01 = (t: number) => Math.max(0, Math.min(1, t));
const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);
const easeInOut = (t: number) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
// Courbes cinéma — sans rebond, ultra fluides
const easeOutExpo = (t: number) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t));
const easeOutQuint = (t: number) => 1 - Math.pow(1 - t, 5);
const easeInOutQuint = (t: number) =>
  t < 0.5 ? 16 * t * t * t * t * t : 1 - Math.pow(-2 * t + 2, 5) / 2;
// "Spring" sans overshoot (rendu cinéma, plus chic qu'un rebond)
const springEase = (t: number) => easeOutQuint(clamp01(t));

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawContainImage(ctx: CanvasRenderingContext2D, img: HTMLImageElement | HTMLCanvasElement, x: number, y: number, w: number, h: number) {
  const iw0 = (img as any).width;
  const ih0 = (img as any).height;
  const ratio = Math.min(w / iw0, h / ih0);
  const iw = iw0 * ratio;
  const ih = ih0 * ratio;
  (ctx as any).imageSmoothingEnabled = true;
  (ctx as any).imageSmoothingQuality = "high";
  ctx.drawImage(img as any, x + (w - iw) / 2, y + (h - ih) / 2, iw, ih);
}

// ─── DÉTOURAGE PRODUIT — v2 (refonte 2026-06) ──────────────────────
// La v1 (flood-fill + smoothstep agressif + silhouette systématique)
// produisait halos sur fonds non blancs, érosion des pixels sombres
// du produit, liseré pixellisé visible. La v2 :
//   0) Bypass si image déjà transparente (PNG ecommerce)
//   1) Sample 4 coins → fond moyen, variance, luminance
//   2) Bypass si variance > 60 OU fond sombre (lifestyle)
//   3) Fond clair, même uniforme : masque alpha réel, jamais multiply
//   4) Flood-fill BFS depuis les bords
//   5) Edge-aware feathering : on n'éteint un pixel candidat que si
//      ≥ N voisins sont eux aussi candidats fond → stoppe les nuages
//      pixelisés en bord de produit
//   6) Décontamination de teinte plafonnée (jamais agressive)
//   7) Silhouette OPT-IN (calcul à la demande, pas systématique)
const cutoutCache = new WeakMap<HTMLImageElement, HTMLCanvasElement>();
function getCutout(img: HTMLImageElement): HTMLCanvasElement | HTMLImageElement {
  const cached = cutoutCache.get(img);
  if (cached) return cached;
  const c = document.createElement("canvas");
  c.width = img.naturalWidth;
  c.height = img.naturalHeight;
  const cx = c.getContext("2d");
  if (!cx) return img;
  cx.drawImage(img, 0, 0);
  try {
    const id = cx.getImageData(0, 0, c.width, c.height);
    const d = id.data;
    const W0 = c.width, H0 = c.height;

    // ── 0) PNG déjà transparent : on respecte le masque d'origine ──
    let cornerAlphaLow = 0, cornerPix = 0;
    const SZ = 24;
    const sampleBlocks: Array<[number, number]> = [
      [0, 0], [W0 - SZ, 0], [0, H0 - SZ], [W0 - SZ, H0 - SZ],
    ];
    for (const [x0, y0] of sampleBlocks) {
      for (let y = y0; y < y0 + SZ && y < H0; y++) {
        for (let x = x0; x < x0 + SZ && x < W0; x++) {
          const a = d[(y * W0 + x) * 4 + 3];
          if (a < 250) cornerAlphaLow++;
          cornerPix++;
        }
      }
    }
    if (cornerAlphaLow / cornerPix > 0.05) {
      (c as any).__alreadyTransparent = true;
      (c as any).__avgLum = 128;
      cutoutCache.set(img, c);
      return c;
    }

    // ── 1) Sample des 4 coins ─────────────────────────────────────
    const sampleCorner = (x0: number, y0: number) => {
      let r = 0, g = 0, b = 0, n = 0;
      for (let y = y0; y < y0 + SZ && y < H0; y++) {
        for (let x = x0; x < x0 + SZ && x < W0; x++) {
          const i = (y * W0 + x) * 4;
          r += d[i]; g += d[i + 1]; b += d[i + 2]; n++;
        }
      }
      return n > 0 ? [r / n, g / n, b / n] : [255, 255, 255];
    };
    const corners = sampleBlocks.map(([x, y]) => sampleCorner(x, y));
    let br = 0, bg = 0, bb = 0;
    for (const [r, g, b] of corners) { br += r; bg += g; bb += b; }
    br /= 4; bg /= 4; bb /= 4;
    let variance = 0;
    for (const [r, g, b] of corners) {
      variance += Math.abs(r - br) + Math.abs(g - bg) + Math.abs(b - bb);
    }
    const bgLum = (br + bg + bb) / 3;
    (c as any).__cornerLum = bgLum;
    (c as any).__cornerVariance = variance;
    (c as any).__cornerRGB = [br, bg, bb];

    // ── 2) Bypass : fond pas exploitable ──────────────────────────
    if (variance > 60 || bgLum < 150) {
      cutoutCache.set(img, c);
      return c;
    }

    // Un fond blanc propre passe aussi par le masque alpha : `multiply`
    // conservait les ombres JPEG et créait un rectangle sur le papier ivoire.

    // ── 4) Flood-fill BFS ────────────────────────────────────────
    const veryLight = bgLum > 220;
    const TOL_FILL = veryLight ? 34 : 22;
    const TOL_HARD = veryLight ? 14 : 8;
    const TOL_SOFT = veryLight ? 46 : 32;
    const total = W0 * H0;
    const isBg = new Uint8Array(total);
    const visited = new Uint8Array(total);
    const stack = new Int32Array(total);
    let sp = 0;
    const TOL_FILL_SQ = TOL_FILL * TOL_FILL;
    const dist2 = (i: number) => {
      const dr = d[i] - br, dg = d[i + 1] - bg, db = d[i + 2] - bb;
      return dr * dr + dg * dg + db * db;
    };
    const pushPx = (x: number, y: number) => {
      const k = y * W0 + x;
      if (visited[k]) return;
      visited[k] = 1;
      if (dist2(k * 4) < TOL_FILL_SQ) {
        isBg[k] = 1;
        stack[sp++] = k;
      }
    };
    for (let x = 0; x < W0; x++) { pushPx(x, 0); pushPx(x, H0 - 1); }
    for (let y = 0; y < H0; y++) { pushPx(0, y); pushPx(W0 - 1, y); }
    while (sp > 0) {
      const k = stack[--sp];
      const x = k % W0, y = (k / W0) | 0;
      if (x > 0)      pushPx(x - 1, y);
      if (x < W0 - 1) pushPx(x + 1, y);
      if (y > 0)      pushPx(x, y - 1);
      if (y < H0 - 1) pushPx(x, y + 1);
    }

    // ── 5) Edge-aware feathering ─────────────────────────────────
    // Un pixel candidat n'est éteint que si ses voisins le sont aussi.
    // Stoppe les nuages pixelisés en bord de produit.
    const TOL_HARD_SQ = TOL_HARD * TOL_HARD;
    const TOL_SOFT_SQ = TOL_SOFT * TOL_SOFT;
    const range = TOL_SOFT - TOL_HARD;
    for (let y = 1; y < H0 - 1; y++) {
      for (let x = 1; x < W0 - 1; x++) {
        const k = y * W0 + x;
        if (!isBg[k]) continue;
        const nb =
          isBg[k - 1] + isBg[k + 1] +
          isBg[k - W0] + isBg[k + W0] +
          isBg[k - W0 - 1] + isBg[k - W0 + 1] +
          isBg[k + W0 - 1] + isBg[k + W0 + 1];
        const i = k * 4;
        const dsq = dist2(i);
        if (nb >= 6 && dsq < TOL_HARD_SQ) {
          d[i + 3] = 0;
        } else if (nb >= 4 && dsq < TOL_SOFT_SQ) {
          const t = (Math.sqrt(dsq) - TOL_HARD) / range;
          const sm = t * t * (3 - 2 * t);
          d[i + 3] = Math.round(d[i + 3] * sm);
          // Décontamination plafonnée à k2 = 1.6 (jamais agressive)
          const k2 = Math.min(1.6, 1 / Math.max(0.55, sm));
          d[i]     = Math.max(0, Math.min(255, br + (d[i]     - br) * k2));
          d[i + 1] = Math.max(0, Math.min(255, bg + (d[i + 1] - bg) * k2));
          d[i + 2] = Math.max(0, Math.min(255, bb + (d[i + 2] - bb) * k2));
        } else if (nb >= 7) {
          d[i + 3] = Math.round(d[i + 3] * 0.78);
        }
        // sinon : pixel ambigu → on garde tel quel
      }
    }
    cx.putImageData(id, 0, 0);

    // Luminance moyenne des pixels opaques (pour décor sous-jacent)
    let lumSum = 0, lumN = 0;
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] > 200) {
        lumSum += (d[i] + d[i + 1] + d[i + 2]) / 3;
        lumN++;
      }
    }
    (c as any).__avgLum = lumN > 0 ? lumSum / lumN : 128;

    // Silhouette : OPT-IN, calculée à la demande via __getSilhouette()
    (c as any).__getSilhouette = () => {
      const sil = document.createElement("canvas");
      sil.width = W0; sil.height = H0;
      const sx = sil.getContext("2d");
      if (sx) {
        sx.drawImage(c, 0, 0);
        sx.globalCompositeOperation = "source-in";
        sx.fillStyle = "rgba(15,15,17,1)";
        sx.fillRect(0, 0, W0, H0);
      }
      return sil;
    };

    cutoutCache.set(img, c);
    return c;

  } catch {
    return img;
  }
}


function drawTopBar(ctx: CanvasRenderingContext2D, label: string, rank: number, total: number, alpha = 1) {
  ctx.save();
  ctx.globalAlpha = alpha;
  // Pas de bandeau plein — juste typographie sur le fond, pour rester aérien
  const y = 70;

  ctx.fillStyle = IVOIRE;
  ctx.font = "600 22px 'Inter','Helvetica',sans-serif";
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  (ctx as any).letterSpacing = "8px";
  ctx.fillText("GOLDEALS CLUB", 60, y);

  ctx.fillStyle = "rgba(20,20,20,0.7)";
  ctx.font = "500 16px 'Inter',sans-serif";
  ctx.textAlign = "right";
  (ctx as any).letterSpacing = "6px";
  ctx.fillText(`${label} · ${String(rank).padStart(2, "0")} / ${String(total).padStart(2, "0")}`, W - 60, y);
  (ctx as any).letterSpacing = "0px";

  // Filet or très fin sous le header
  ctx.fillStyle = "rgba(20,20,20,0.25)";
  ctx.fillRect(60, y + 26, W - 120, 1);

  ctx.textBaseline = "alphabetic";
  ctx.restore();
}

function drawCharcoalBg(ctx: CanvasRenderingContext2D, t01: number) {
  // ── Paper & Ink éditorial ─────────────────────────────────────────────
  if (activePresetName === "paper") {
    // Fond papier ultra-mat, dégradé chaud à peine perceptible
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, "#f6f4ef");
    g.addColorStop(0.55, "#f1eee7");
    g.addColorStop(1, "#ebe7df");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    // Halo très léger, off-center (lumière de fenêtre éditoriale)
    const halo = ctx.createRadialGradient(W * 0.32, H * 0.30, 60, W * 0.32, H * 0.30, W * 0.95);
    halo.addColorStop(0, "rgba(255,253,247,0.55)");
    halo.addColorStop(0.55, "rgba(255,253,247,0.08)");
    halo.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = halo;
    ctx.fillRect(0, 0, W, H);

    // Vignette sourde
    const vign = ctx.createRadialGradient(W / 2, H * 0.55, W * 0.45, W / 2, H * 0.55, W * 0.95);
    vign.addColorStop(0, "rgba(0,0,0,0)");
    vign.addColorStop(1, "rgba(35,32,28,0.10)");
    ctx.fillStyle = vign;
    ctx.fillRect(0, 0, W, H);

    // Grain papier (mélange clair/sombre, très discret)
    ctx.save();
    ctx.globalAlpha = 0.045;
    for (let i = 0; i < 320; i++) {
      const gx = (i * 137.13) % W;
      const gy = (i * 241.91) % H;
      ctx.fillStyle = i % 3 === 0 ? "#000" : "#fff";
      ctx.fillRect(gx, gy, 1.5, 1.5);
    }
    ctx.restore();
    return;
  }

  // ── Presets historiques (zara / charcoal / ivoire) ──────────────────
  const drift = Math.sin(t01 * Math.PI) * 0.03;
  const bgGrad = ctx.createLinearGradient(0, 0, 0, H);
  bgGrad.addColorStop(0, CHARCOAL_TOP);
  bgGrad.addColorStop(0.6 + drift, CHARCOAL_MID);
  bgGrad.addColorStop(1, CHARCOAL_BOT);
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, W, H);

  const haloR = ctx.createRadialGradient(W / 2, H * 0.42, 80, W / 2, H * 0.42, W * 0.75);
  haloR.addColorStop(0, activePalette.haloInner);
  haloR.addColorStop(0.5, activePalette.haloMid);
  haloR.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = haloR;
  ctx.fillRect(0, 0, W, H);

  const vign = ctx.createRadialGradient(W / 2, H * 0.5, W * 0.35, W / 2, H * 0.5, W * 0.95);
  vign.addColorStop(0, "rgba(0,0,0,0)");
  vign.addColorStop(1, activePalette.vignette);
  ctx.fillStyle = vign;
  ctx.fillRect(0, 0, W, H);

  ctx.save();
  ctx.globalAlpha = activePalette.grainOnDark ? 0.05 : 0.035;
  for (let i = 0; i < 130; i++) {
    const gx = (i * 137.13) % W;
    const gy = (i * 241.91) % H;
    const dark = i % 2 === 0;
    ctx.fillStyle = activePalette.grainOnDark
      ? (dark ? "#ffffff" : "#000000")
      : (dark ? "#000000" : "#ffffff");
    ctx.fillRect(gx, gy, 2, 2);
  }
  ctx.restore();
}

// ── Hairline éditoriale : cadre haut/bas du frame Paper&Ink ───────────
function drawEditorialFrame(ctx: CanvasRenderingContext2D, alpha = 1) {
  if (activePresetName !== "paper") return;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = "rgba(13,13,13,0.22)";
  // Hairline top + bottom
  ctx.fillRect(60, 92, W - 120, 1);
  ctx.fillRect(60, H - 92, W - 120, 1);
  // Marqueurs de coin discrets
  ctx.fillRect(60, 80, 1, 24);
  ctx.fillRect(W - 61, 80, 1, 24);
  ctx.fillRect(60, H - 104, 1, 24);
  ctx.fillRect(W - 61, H - 104, 1, 24);
  ctx.restore();
}

// ─── Rendu "Instagram ad" : fond studio gris, header marque + titre,
//     bloc prix rouge encadré à droite, produit détouré centré,
//     CTA pilule blanche "Acheter" + barre noire "Sponsorisé".
// Legacy aliases — conservés pour minimiser le diff. Source de vérité : VIDEO_COLORS.
const RED_ACCENT = VIDEO_COLORS.red;
const INK_BLACK = VIDEO_COLORS.ink;
const LINK_BLUE = VIDEO_COLORS.link;


// ════════════════════════════════════════════════════════════════════
//  Paper & Ink editorial — header / prix / CTA / crédit
// ════════════════════════════════════════════════════════════════════

const SERIF_FAMILY = "'Playfair Display','Didot',Georgia,serif";
const SANS_FAMILY = "'Inter','Helvetica',sans-serif";

/** Famille d'affichage (titres/prix) — surchargée par les réglages de style. */
const displayFamily = (fallback: string) =>
  activeStyleCfg?.display_font
    ? `'${activeStyleCfg.display_font}','Archivo',${SANS_FAMILY}`
    : fallback;


/** Petit utilitaire texte avec lettrage espacé (caps editorial). */
function drawCapsText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  opts: { weight?: number; size?: number; tracking?: number; color?: string; align?: CanvasTextAlign } = {},
) {
  const { weight = 500, size = 20, tracking = 4, color = IVOIRE, align = "left" } = opts;
  ctx.save();
  ctx.font = `${weight} ${size}px ${SANS_FAMILY}`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = "alphabetic";
  (ctx as any).letterSpacing = `${tracking}px`;
  ctx.fillText(text, x, y);
  (ctx as any).letterSpacing = "0px";
  ctx.restore();
}

function drawAdHeader(
  ctx: CanvasRenderingContext2D,
  deal: Deal,
  reveal: number,
  exit: number,
  logo: HTMLCanvasElement | null,
) {
  const alpha = reveal * (1 - exit);
  const slide = (1 - reveal) * 24;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(0, -slide);

  // ── Rail éditorial tout en haut : signature + numéro d'édition ──
  drawCapsText(ctx, "GOLDEALS · ÉDITION", 60, 80, {
    weight: 600, size: 19, tracking: 6, color: activePalette.inkSoft,
  });
  // Numéro d'édition à droite (date du jour)
  const now = new Date();
  const dateLabel = `${String(now.getDate()).padStart(2, "0")}.${String(now.getMonth() + 1).padStart(2, "0")}.${String(now.getFullYear()).slice(-2)}`;
  drawCapsText(ctx, dateLabel, W - 60, 80, {
    weight: 500, size: 18, tracking: 4, color: activePalette.inkSoft, align: "right",
  });

  // ── Bloc marque ──
  let brandBlockBottom = 220;
  if (logo && logo.width > 0) {
    const targetH = 90;
    const ratio = logo.width / logo.height;
    const maxW = 340;
    const finalW = Math.min(targetH * ratio, maxW);
    const finalH = finalW / ratio;
    ctx.drawImage(logo, 60, 150, finalW, finalH);
    brandBlockBottom = 150 + finalH;
  } else {
    // Fallback nom marque : la typographie suit la direction artistique
    ctx.fillStyle = IVOIRE;
    if (activePresetName === "adidas" || activePresetName === "nike") {
      ctx.font = `900 88px 'Archivo Black','Archivo',${SANS_FAMILY}`;
      (ctx as any).letterSpacing = "-2px";
    } else {
      ctx.font = `italic 700 78px ${SERIF_FAMILY}`;
    }
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
    ctx.fillText((deal.brand || "—"), 60, 220);
    (ctx as any).letterSpacing = "0px";
    brandBlockBottom = 240;
  }

  // ── Hairline + label eyebrow par direction ──
  const hairY = brandBlockBottom + 24;
  ctx.fillStyle = "rgba(13,13,13,0.20)";
  ctx.fillRect(60, hairY, W - 120, 1);
  const eyebrowLabel =
    activeStyleCfg?.eyebrow_label ||
    (activePresetName === "adidas" ? "DEAL OF THE DAY" :
     activePresetName === "nike"   ? "TODAY'S DROP" :
     activePresetName === "zara"   ? "Sélection du jour" :
     "L'OBJET DU JOUR");
  drawCapsText(ctx, eyebrowLabel, 60, hairY + 28, {
    weight: 600, size: 17, tracking: 5, color: activePalette.inkSoft,
  });

  // ── Titre produit — typographie par direction artistique ──────
  ctx.fillStyle = IVOIRE;
  let titleLineH = 50;
  const tSize = activeStyleCfg?.title_font_size;
  if (activePresetName === "adidas") {
    const s = tSize ?? 52;
    ctx.font = `900 ${s}px ${displayFamily(`'Archivo Black','Archivo',${SANS_FAMILY}`)}`;
    (ctx as any).letterSpacing = "-1px";
    titleLineH = s + 4;
  } else if (activePresetName === "nike") {
    const s = tSize ?? 50;
    ctx.font = `800 ${s}px ${displayFamily(`'Archivo',${SANS_FAMILY}`)}`;
    (ctx as any).letterSpacing = "-1px";
    titleLineH = s + 4;
  } else if (activePresetName === "zara") {
    const s = tSize ?? 52;
    ctx.font = `italic 400 ${s}px ${displayFamily(SERIF_FAMILY)}`;
    titleLineH = s + 6;
  } else {
    ctx.font = `italic 500 46px ${SERIF_FAMILY}`;

  }
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  const upper = activeStyleCfg
    ? activeStyleCfg.title_uppercase
    : activePresetName === "adidas" || activePresetName === "nike";

  const rawTitle = upper ? (deal.title || "").toUpperCase() : (deal.title || "");
  const titleMax = W - 120;
  const words = rawTitle.split(/\s+/);
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    const test = cur ? cur + " " + w : w;
    if (ctx.measureText(test).width > titleMax && cur) {
      lines.push(cur);
      cur = w;
      if (lines.length === 2) break;
    } else cur = test;
  }
  if (cur && lines.length < 2) lines.push(cur);
  if (lines.length === 2 && ctx.measureText(lines[1]).width > titleMax) {
    while (lines[1].length > 4 && ctx.measureText(lines[1] + "…").width > titleMax) {
      lines[1] = lines[1].slice(0, -1);
    }
    lines[1] = lines[1] + "…";
  }
  const titleStartY = hairY + 76;
  lines.forEach((ln, i) => ctx.fillText(ln, 60, titleStartY + i * titleLineH));
  (ctx as any).letterSpacing = "0px";

  ctx.restore();
}

function drawAdPriceBlock(
  ctx: CanvasRenderingContext2D,
  deal: Deal,
  reveal: number,
  exit: number,
  debugBadge = false,
) {
  const alpha = reveal * (1 - exit);
  ctx.save();
  ctx.globalAlpha = alpha;

  const priceVal = deal.sale_price != null ? Number(deal.sale_price) : 0;
  const origVal = deal.original_price != null ? Number(deal.original_price) : 0;
  const hasOrig = origVal > priceVal && priceVal > 0;
  const discount = hasOrig ? Math.round((1 - priceVal / origVal) * 100) : 0;

  // Format prix : on garde 2 décimales seulement si elles ne sont pas .00
  const fmt = (n: number) => {
    const r = Math.round(n * 100) / 100;
    return Number.isInteger(r) ? `${r}` : r.toFixed(2);
  };
  const priceTxt = `${fmt(priceVal)} €`;

  // ════════════════════════════════════════════════════════════════
  // VARIANTES PAR DIRECTION ARTISTIQUE — branches dédiées
  // (paper/charcoal/ivoire restent sur l'éditorial historique en bas)
  // ════════════════════════════════════════════════════════════════

  // ─── ADIDAS — geometric & graphic ─────────────────────────────
  // Bloc ink franc en bas, prix XXL display, dossard -DISCOUNT% en
  // inverse à droite, 3-stripes au-dessus du bloc.
  if (activePresetName === "adidas") {
    const blockY = H - 560;
    const blockH = 380;
    // 3-stripes
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = "#0a0a0a";
      ctx.fillRect(60, blockY - 40 + i * 8, W - 120, 3);
    }
    // Bloc ink plein
    ctx.fillStyle = "#0a0a0a";
    ctx.fillRect(0, blockY, W, blockH);
    // Eyebrow
    ctx.save();
    ctx.fillStyle = "rgba(244,241,234,0.55)";
    ctx.font = `700 18px ${SANS_FAMILY}`;
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
    (ctx as any).letterSpacing = "6px";
    ctx.fillText(activeStyleCfg?.price_label || "PRIX MEMBRE", 60, blockY + 56);
    (ctx as any).letterSpacing = "0px";
    ctx.restore();
    // Prix XXL display
    ctx.fillStyle = "#f4f1ea";
    ctx.font = `900 ${activeStyleCfg?.price_font_size ?? 200}px ${displayFamily(`'Archivo Black','Archivo',${SANS_FAMILY}`)}`;
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
    ctx.fillText(priceTxt, 50, blockY + 240);
    if (hasOrig && (activeStyleCfg?.show_discount_chip ?? true)) {

      // Dossard -DISCOUNT% en inverse à droite
      const chipW = 240, chipH = 110;
      const chipX = W - 60 - chipW;
      const chipY = blockY + 130;
      ctx.fillStyle = "#f4f1ea";
      ctx.fillRect(chipX, chipY, chipW, chipH);
      ctx.fillStyle = "#0a0a0a";
      ctx.font = `900 76px 'Archivo Black','Archivo',${SANS_FAMILY}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(`−${discount}%`, chipX + chipW / 2, chipY + chipH / 2 + 4);
      // Prix barré au-dessus du chip
      if (activeStyleCfg?.show_strikethrough ?? true) {
      ctx.fillStyle = "rgba(244,241,234,0.55)";

      ctx.font = `600 30px ${SANS_FAMILY}`;
      ctx.textAlign = "right";
      ctx.textBaseline = "alphabetic";
      const opTxt = `${fmt(origVal)} €`;
      ctx.fillText(opTxt, W - 60, chipY - 22);
      const opW = ctx.measureText(opTxt).width;
      ctx.strokeStyle = "rgba(244,241,234,0.55)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(W - 60 - opW - 4, chipY - 32);
      ctx.lineTo(W - 60 + 4, chipY - 32);
      ctx.stroke();
      }
    }

    ctx.restore();
    return;
  }

  // ─── NIKE — athletic & kinetic ────────────────────────────────
  // Carte ink à droite, chip orange massif −DISCOUNT%, prix sur deux
  // niveaux, vibe kinetic.
  if (activePresetName === "nike") {
    const blockY = H - 540;
    const blockH = 360;
    ctx.fillStyle = "#0a0a0a";
    ctx.fillRect(0, blockY, W, blockH);
    // Eyebrow Bebas
    ctx.save();
    ctx.fillStyle = "rgba(244,241,234,0.5)";
    ctx.font = `400 26px 'Bebas Neue','Oswald',${SANS_FAMILY}`;
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
    (ctx as any).letterSpacing = "8px";
    ctx.fillText(activeStyleCfg?.price_label || "MEMBER PRICE", 60, blockY + 56);
    (ctx as any).letterSpacing = "0px";
    ctx.restore();
    // Prix XXL Archivo
    ctx.fillStyle = "#f4f1ea";
    ctx.font = `900 ${activeStyleCfg?.price_font_size ?? 220}px ${displayFamily(`'Archivo Black','Archivo',${SANS_FAMILY}`)}`;
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
    ctx.fillText(priceTxt, 50, blockY + 260);
    if (hasOrig && (activeStyleCfg?.show_discount_chip ?? true)) {

      // Chip orange Nike massif
      const chipW = 280, chipH = 130;
      const chipX = W - 60 - chipW;
      const chipY = blockY + 120;
      ctx.fillStyle = "#fa5400";
      ctx.fillRect(chipX, chipY, chipW, chipH);
      // Skew léger pour l'effet kinetic
      ctx.fillStyle = "#ffffff";
      ctx.font = `900 88px 'Archivo Black','Archivo',${SANS_FAMILY}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(`−${discount}%`, chipX + chipW / 2, chipY + chipH / 2 + 6);
      // Prix barré au-dessus
      if (activeStyleCfg?.show_strikethrough ?? true) {
      ctx.fillStyle = "rgba(244,241,234,0.45)";

      ctx.font = `500 30px ${SANS_FAMILY}`;
      ctx.textAlign = "right";
      ctx.textBaseline = "alphabetic";
      const opTxt = `${fmt(origVal)} €`;
      ctx.fillText(opTxt, W - 60, chipY - 22);
      const opW = ctx.measureText(opTxt).width;
      ctx.strokeStyle = "rgba(244,241,234,0.45)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(W - 60 - opW - 4, chipY - 32);
      ctx.lineTo(W - 60 + 4, chipY - 32);
      ctx.stroke();
      }
    }

    ctx.restore();
    return;
  }

  // ─── ZARA — editorial fashion ─────────────────────────────────
  // Composition centrée, prix serif italic monumentale, prix barré
  // discret en-dessous, AUCUN chip de discount, beaucoup d'air.
  if (activePresetName === "zara") {
    const centerY = H - 320;
    // Eyebrow centré
    ctx.save();
    ctx.fillStyle = "rgba(26,26,26,0.5)";
    ctx.font = `500 17px ${SANS_FAMILY}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "alphabetic";
    (ctx as any).letterSpacing = "10px";
    ctx.fillText(activeStyleCfg?.price_label || "PRIX", W / 2, centerY - 180);
    (ctx as any).letterSpacing = "0px";
    ctx.restore();
    // Hairline éditoriale au-dessus
    ctx.fillStyle = "rgba(26,26,26,0.2)";
    ctx.fillRect(W / 2 - 24, centerY - 156, 48, 1);
    // Prix XXL serif italic
    ctx.fillStyle = "#0a0a0a";
    ctx.font = `italic 400 ${activeStyleCfg?.price_font_size ?? 180}px ${displayFamily(SERIF_FAMILY)}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "alphabetic";
    ctx.fillText(priceTxt, W / 2, centerY);
    if (hasOrig && (activeStyleCfg?.show_strikethrough ?? true)) {

      // Prix barré + −DISCOUNT% sur une seule ligne, fin, gris
      const opTxt = `${fmt(origVal)} €  ·  −${discount}%`;
      ctx.fillStyle = "rgba(26,26,26,0.5)";
      ctx.font = `500 28px ${SANS_FAMILY}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "alphabetic";
      (ctx as any).letterSpacing = "4px";
      ctx.fillText(opTxt, W / 2, centerY + 56);
      const opW = ctx.measureText(opTxt).width;
      // Ligne barrée uniquement sur le prix d'origine (gauche)
      const onlyOp = `${fmt(origVal)} €`;
      const onlyOpW = ctx.measureText(onlyOp).width;
      ctx.strokeStyle = "rgba(26,26,26,0.5)";
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      const startX = W / 2 - opW / 2;
      ctx.moveTo(startX, centerY + 48);
      ctx.lineTo(startX + onlyOpW + 8, centerY + 48);
      ctx.stroke();
      (ctx as any).letterSpacing = "0px";
    }
    ctx.restore();
    return;
  }

  // ─── Fallback : éditorial paper historique (paper/charcoal/ivoire) ──


  // ── Bande prix éditoriale en bas du frame (avant le crédit) ────────
  const bandY = H - 500;
  const bandH = 170;

  // Hairline supérieure + label "PRIX"
  ctx.fillStyle = "rgba(13,13,13,0.22)";
  ctx.fillRect(60, bandY, W - 120, 1);
  drawCapsText(ctx, "PRIX", 60, bandY + 32, {
    weight: 600, size: 17, tracking: 6, color: activePalette.inkSoft,
  });
  if (hasOrig) {
    drawCapsText(ctx, `-${discount}%`, W - 60, bandY + 32, {
      weight: 700, size: 19, tracking: 4, color: IVOIRE, align: "right",
    });
  }

  // Prix principal en serif italic massif, baseline alignée à la bande
  ctx.fillStyle = IVOIRE;
  ctx.font = `italic 500 138px ${SERIF_FAMILY}`;
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  const priceY = bandY + bandH;
  ctx.fillText(priceTxt, 60, priceY);
  const priceW = ctx.measureText(priceTxt).width;

  // Prix barré aligné droite, sur la même baseline du chiffre principal
  if (hasOrig) {
    const opTxt = `${fmt(origVal)} €`;
    ctx.font = `500 34px ${SANS_FAMILY}`;
    ctx.fillStyle = activePalette.inkSoft;
    ctx.textAlign = "right";
    ctx.fillText(opTxt, W - 60, priceY - 14);
    const opW = ctx.measureText(opTxt).width;
    ctx.strokeStyle = activePalette.inkSoft;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(W - 60 - opW - 4, priceY - 24);
    ctx.lineTo(W - 60 + 4, priceY - 24);
    ctx.stroke();
  }

  // Hairline sous la bande prix
  ctx.fillStyle = "rgba(13,13,13,0.22)";
  ctx.fillRect(60, priceY + 30, W - 120, 1);

  // ── Debug : indicateur de luminance derrière le prix (pour mémoire) ─
  if (debugBadge) {
    const sampleRect = getBadgeSampleRect(ctx, 60, priceY - 110, priceW, 110);
    const sampleLum = sampleAreaLuminance(ctx, sampleRect.x, sampleRect.y, sampleRect.w, sampleRect.h);
    const badge = pickBadgeContrast(sampleLum);
    const dbgW = 280, dbgH = 96;
    const dbgX = W - 60 - dbgW;
    const dbgY = priceY + 50;
    ctx.save();
    ctx.globalAlpha = alpha * 0.9;
    ctx.fillStyle = "#0a0a0a";
    roundRect(ctx, dbgX, dbgY, dbgW, dbgH, VIDEO_RADII.sm);
    ctx.fill();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = "#fff";
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
    ctx.font = `500 16px ${SANS_FAMILY}`;
    ctx.fillText(`Lum prix : ${Math.round(sampleLum)}`, dbgX + 14, dbgY + 28);
    ctx.fillText(`Encre    : ${badge.isLightBg ? "noire" : "blanche"}`, dbgX + 14, dbgY + 52);
    ctx.fillText(`Scrim    : ${badge.scrim > 0 ? badge.scrim.toFixed(2) : "—"}`, dbgX + 14, dbgY + 76);
    ctx.restore();
  }

  ctx.restore();
}

function drawAdCTA(ctx: CanvasRenderingContext2D, alpha: number) {
  ctx.save();
  ctx.globalAlpha = alpha;

  // CTA éditorial : pas de pilule. Petit mot puis flèche → goldealsclub.com
  const labelY = H - 140;

  // Hairline gauche / droite encadrant le CTA
  ctx.fillStyle = "rgba(13,13,13,0.22)";
  ctx.fillRect(60, labelY - 36, W - 120, 1);

  ctx.fillStyle = IVOIRE;
  ctx.font = `500 38px ${SANS_FAMILY}`;
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  (ctx as any).letterSpacing = "4px";
  const label = "VOIR L'OFFRE";
  ctx.fillText(label, 60, labelY);
  const labelW = ctx.measureText(label).width;
  (ctx as any).letterSpacing = "0px";

  // Flèche éditoriale juste après le label
  const arrowX = 60 + labelW + 32;
  const arrowY = labelY - 12;
  ctx.strokeStyle = IVOIRE;
  ctx.lineWidth = 2;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(arrowX, arrowY);
  ctx.lineTo(arrowX + 70, arrowY);
  ctx.moveTo(arrowX + 56, arrowY - 12);
  ctx.lineTo(arrowX + 70, arrowY);
  ctx.lineTo(arrowX + 56, arrowY + 12);
  ctx.stroke();

  // URL à droite
  drawCapsText(ctx, "GOLDEALSCLUB.COM", W - 60, labelY, {
    weight: 600, size: 20, tracking: 5, color: IVOIRE, align: "right",
  });

  ctx.restore();
}

function drawSponsoBar(ctx: CanvasRenderingContext2D, alpha: number) {
  ctx.save();
  ctx.globalAlpha = alpha;
  // Plus de bandeau noir : un simple crédit éditorial centré, sur le papier.
  drawCapsText(ctx, "ÉDITION QUOTIDIENNE · GOLDEALS CLUB", W / 2, H - 56, {
    weight: 500, size: 16, tracking: 6, color: activePalette.inkSoft, align: "center",
  });
  ctx.restore();
}

export function drawDealFullScreen(
  ctx: CanvasRenderingContext2D,
  deal: Deal,
  img: HTMLImageElement | null,
  reveal: number,
  exit: number,
  rank: number,
  hold: number, // 0..1 progression à l'intérieur du hold (pour ken-burns)
  drawBg: boolean = true,
  logo: HTMLCanvasElement | null = null,
  debugBadge = false,
) {
  if (drawBg) drawCharcoalBg(ctx, hold);

  // Zone produit : centre, sous le header, au-dessus du CTA
  // Zone produit : sous le bloc titre, au-dessus de la bande prix
  const stageY = 510;
  const stageH = 880;
  const cxC = W / 2;
  const cyC = stageY + stageH * 0.5;

  const revealE = easeOutExpo(clamp01(reveal));
  const exitE = easeInOutQuint(clamp01(exit));
  const alphaK = (1 - exitE) * revealE;
  const slideIn = (1 - revealE) * 50;
  const slideOut = exitE * -45;
  const exitScale = 1 + exitE * 0.04;

  // Ombre au sol douce
  ctx.save();
  ctx.globalAlpha = 0.22 * revealE * (1 - exitE);
  const groundY = stageY + stageH - 30;
  const shGrad = ctx.createRadialGradient(cxC, groundY, 20, cxC, groundY, W * 0.38);
  shGrad.addColorStop(0, "rgba(0,0,0,0.55)");
  shGrad.addColorStop(0.5, "rgba(0,0,0,0.18)");
  shGrad.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = shGrad;
  ctx.beginPath();
  ctx.ellipse(cxC, groundY, W * 0.30, 26, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Produit détouré centré + ken-burns subtil
  ctx.save();
  ctx.globalAlpha = alphaK;
  if (img) {
    const padImg = 110;
    const baseW = W - padImg * 2;
    const baseH = stageH - padImg * 0.6;
    const kbScale = (0.96 + 0.04 * revealE) * (1 + 0.03 * hold) * exitScale;
    const drift = Math.sin(hold * Math.PI) * 5;
    const drawW = baseW * kbScale;
    const drawH = baseH * kbScale;
    const ix = (W - drawW) / 2 + drift;
    const iy = stageY + (stageH - drawH) / 2 + slideIn + slideOut;

    const cut = getCutout(img);
    const alreadyTransparent = !!(cut as any).__alreadyTransparent;
    const avgLum           = (cut as any).__avgLum ?? 128;
    const isProductLight   = avgLum > 195;

    // ─── CAS 1 — PNG ecommerce déjà transparent ───────────────────
    // Le masque alpha d'origine est presque toujours meilleur que
    // tout ce qu'on pourrait recalculer. On respecte, on pose une
    // ombre douce, c'est tout.
    if (alreadyTransparent) {
      applyShadow(ctx, isProductLight ? VIDEO_SHADOWS.productLight : VIDEO_SHADOWS.product);
      drawContainImage(ctx, img, ix, iy, drawW, drawH);
      clearShadow(ctx);

    // ─── CAS 2 — Fond studio détouré ou image lifestyle ──────────
    } else {
      // Halo doux derrière les produits clairs pour la lisibilité
      if (isProductLight) {
        ctx.save();
        ctx.globalAlpha = alphaK * 0.92;
        const plateCx = ix + drawW / 2;
        const plateCy = iy + drawH / 2;
        const plateR = Math.min(drawW, drawH) * 0.58;
        const plate = ctx.createRadialGradient(
          plateCx, plateCy, plateR * 0.15,
          plateCx, plateCy, plateR,
        );
        const onPaper = activePresetName === "paper" || activePresetName === "zara"
          || activePresetName === "adidas" || activePresetName === "nike" || activePresetName === "ivoire";
        const c0 = onPaper ? "rgba(80,72,62,0.22)" : "rgba(28,28,30,0.78)";
        const c1 = onPaper ? "rgba(80,72,62,0.10)" : "rgba(28,28,30,0.45)";
        const c2 = onPaper ? "rgba(80,72,62,0)"    : "rgba(28,28,30,0)";
        plate.addColorStop(0, c0);
        plate.addColorStop(0.55, c1);
        plate.addColorStop(1, c2);
        ctx.fillStyle = plate;
        ctx.beginPath();
        ctx.ellipse(plateCx, plateCy, plateR * 1.05, plateR * 0.95, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        ctx.save();
        ctx.globalAlpha = alphaK;
      }

      applyShadow(ctx, isProductLight ? VIDEO_SHADOWS.productLight : VIDEO_SHADOWS.product);
      drawContainImage(ctx, cut, ix, iy, drawW, drawH);
      clearShadow(ctx);

      // Aucun contour artificiel : même traitement propre pour les trois styles.

      if (isProductLight) ctx.restore();
    }




  } else {
    ctx.fillStyle = INK_BLACK;
    ctx.globalAlpha = 0.08 * alphaK;
    ctx.font = VIDEO_TYPO.monogram;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText((deal.brand || "G").charAt(0).toUpperCase(), cxC, cyC);
  }
  ctx.restore();

  // Cadre éditorial hairline (uniquement preset paper)
  drawEditorialFrame(ctx, (1 - exitE) * revealE);

  // Header marque + titre (gauche) — entrée légère
  drawAdHeader(ctx, deal, revealE, exitE, logo);

  // Bande prix éditoriale (bas)
  drawAdPriceBlock(ctx, deal, revealE, exitE, debugBadge);

  // CTA + crédit — fade-in après le produit
  const ctaAlpha = easeOutExpo(clamp01((reveal - 0.25) / 0.6)) * (1 - exitE);
  drawAdCTA(ctx, ctaAlpha);
  drawSponsoBar(ctx, ctaAlpha);

  ctx.globalAlpha = 1;
}

export function drawSelectionFrame(
  ctx: CanvasRenderingContext2D,
  t: number,
  selection: Selection,
  imgs: (HTMLImageElement | null)[],
  totalSec: number,
  logos: (HTMLCanvasElement | null)[] = [],
  debugBadge = false,
  perDealSec = PER_DEAL_SEC,
) {
  const n = selection.deals.length;

  // ══════════════════ INTRO — Paper & Ink éditorial ══════════════════
  if (t < INTRO) {
    const k = easeOut(t / INTRO);
    drawCharcoalBg(ctx, t / INTRO);
    drawEditorialFrame(ctx, k);

    ctx.globalAlpha = k;

    // Rail haut : signature + date
    drawCapsText(ctx, "GOLDEALS · ÉDITION", 60, 80, {
      weight: 600, size: 19, tracking: 6, color: activePalette.inkSoft,
    });
    const now = new Date();
    const dateLabel = `${String(now.getDate()).padStart(2, "0")}.${String(now.getMonth() + 1).padStart(2, "0")}.${String(now.getFullYear()).slice(-2)}`;
    drawCapsText(ctx, dateLabel, W - 60, 80, {
      weight: 500, size: 18, tracking: 4, color: activePalette.inkSoft, align: "right",
    });

    // Eyebrow centré
    drawCapsText(ctx, "ÉDITION QUOTIDIENNE", W / 2, H / 2 - 320, {
      weight: 600, size: 22, tracking: 10, color: activePalette.inkSoft, align: "center",
    });

    // Filet central
    ctx.fillStyle = "rgba(13,13,13,0.22)";
    ctx.fillRect(W / 2 - 30, H / 2 - 280, 60, 1);

    // Hero serif italic : "Le Top N°"
    ctx.fillStyle = IVOIRE;
    ctx.font = `italic 400 180px ${SERIF_FAMILY}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const scale = 0.94 + 0.06 * springEase(k);
    ctx.save();
    ctx.translate(W / 2, H / 2 - 110);
    ctx.scale(scale, scale);
    ctx.fillText("Sélection", 0, 0);
    ctx.restore();

    // Sous-titre serif (chiffre)
    ctx.fillStyle = IVOIRE;
    ctx.font = `italic 500 110px ${SERIF_FAMILY}`;
    ctx.fillText(`N° 0${Math.min(n, 9)}`, W / 2, H / 2 + 40);

    // Label sélection en caps
    drawCapsText(ctx, selection.label.toUpperCase(), W / 2, H / 2 + 200, {
      weight: 500, size: 22, tracking: 8, color: activePalette.inkSoft, align: "center",
    });

    // Hairline bas + crédit
    ctx.fillStyle = "rgba(13,13,13,0.22)";
    ctx.fillRect(60, H - 200, W - 120, 1);
    drawCapsText(ctx, "GOLDEALSCLUB.COM", W / 2, H - 150, {
      weight: 600, size: 22, tracking: 8, color: IVOIRE, align: "center",
    });

    ctx.globalAlpha = 1;
    ctx.textBaseline = "alphabetic";
    return;
  }

  // ══════════════════ OUTRO — Paper & Ink éditorial ══════════════════
  if (t > totalSec - OUTRO) {
    const k = easeOut((t - (totalSec - OUTRO)) / OUTRO);
    drawCharcoalBg(ctx, 1);
    drawEditorialFrame(ctx, k);
    ctx.globalAlpha = k;

    // Rail haut signature
    drawCapsText(ctx, "GOLDEALS · ÉDITION", 60, 80, {
      weight: 600, size: 19, tracking: 6, color: activePalette.inkSoft,
    });

    // Eyebrow
    drawCapsText(ctx, "MERCI DE VOTRE LECTURE", W / 2, H / 2 - 300, {
      weight: 600, size: 22, tracking: 10, color: activePalette.inkSoft, align: "center",
    });
    ctx.fillStyle = "rgba(13,13,13,0.22)";
    ctx.fillRect(W / 2 - 30, H / 2 - 260, 60, 1);

    // Hero serif italic
    ctx.fillStyle = IVOIRE;
    ctx.font = `italic 400 150px ${SERIF_FAMILY}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("À demain.", W / 2, H / 2 - 90);

    // Tagline en sans
    ctx.fillStyle = activePalette.inkSoft;
    ctx.font = `400 32px ${SANS_FAMILY}`;
    ctx.fillText("Une nouvelle sélection chaque jour.", W / 2, H / 2 + 30);

    // Hairline + URL serif
    ctx.fillStyle = "rgba(13,13,13,0.22)";
    ctx.fillRect(W / 2 - 200, H / 2 + 130, 400, 1);

    ctx.fillStyle = IVOIRE;
    ctx.font = `italic 500 78px ${SERIF_FAMILY}`;
    ctx.fillText("goldealsclub.com", W / 2, H / 2 + 230);

    drawCapsText(ctx, "ABONNEZ-VOUS", W / 2, H - 150, {
      weight: 600, size: 20, tracking: 8, color: activePalette.inkSoft, align: "center",
    });
    (ctx as any).letterSpacing = "0px";
    ctx.globalAlpha = 1;
    ctx.textBaseline = "alphabetic";
    return;
  }

  // SLIDESHOW
  const slideT = t - INTRO;
  const idx = Math.min(n - 1, Math.floor(slideT / perDealSec));
  const localT = slideT - idx * perDealSec;

  // Fenêtres : entrée 1.0s, transition crossfade 1.8s entre deals (ultra doux à 60fps)
  const REVEAL_DUR = 1.0;
  const TRANS_DUR = 1.8;

  // Fond une seule fois — les deals sont composités par dessus
  drawCharcoalBg(ctx, clamp01(localT / perDealSec));

  // Crossfade : on dessine le suivant qui monte, puis le courant qui s'efface par-dessus.
  const inTransition = idx < n - 1 && localT > perDealSec - TRANS_DUR;
  if (inTransition) {
    const ttRaw = clamp01((localT - (perDealSec - TRANS_DUR)) / TRANS_DUR);
    // Courbe ease-in-out plus douce → pas de jump perceptible
    const tt = easeInOutQuint(ttRaw);
    const nextReveal = tt;
    const nextHold = tt * 0.3;
    drawDealFullScreen(
      ctx,
      selection.deals[idx + 1],
      imgs[idx + 1],
      nextReveal,
      0,
      idx + 2,
      nextHold,
      false,
      logos[idx + 1] ?? null,
      debugBadge,
    );
    const curHold = clamp01(localT / perDealSec);
    drawDealFullScreen(
      ctx,
      selection.deals[idx],
      imgs[idx],
      1,
      tt,
      idx + 1,
      curHold,
      false,
      logos[idx] ?? null,
      debugBadge,
    );
    return;
  }

  const reveal = clamp01(localT / REVEAL_DUR);
  const hold = clamp01(localT / perDealSec);
  drawDealFullScreen(ctx, selection.deals[idx], imgs[idx], reveal, 0, idx + 1, hold, false, logos[idx] ?? null, debugBadge);
}

export default function AdminVideoPage() {
  const { user } = useAuth();
  const [isAdmin, setIsAdmin] = useState<boolean | null>(null);
  const [brief, setBrief] = useState<Brief | null>(null);
  const [loading, setLoading] = useState(true);
  const [renderingIdx, setRenderingIdx] = useState<number | null>(null);
  const [progress, setProgress] = useState(0);
  const [videoUrls, setVideoUrls] = useState<Record<number, string>>({});
  const [editableCaption, setEditableCaption] = useState("");
  const [history, setHistory] = useState<any[]>([]);
  const [uploadingIdx, setUploadingIdx] = useState<number | null>(null);
  const [bgPreset, setBgPreset] = useState<BgPreset>("paper");
  const [debugBadge, setDebugBadge] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const debugCanvasRef = useRef<HTMLCanvasElement>(null);
  const captionRef = useRef<HTMLTextAreaElement>(null);

  const loadHistory = async () => {
    const { data } = await supabase
      .from("generated_videos" as any)
      .select("*")
      .order("brief_date", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(100);
    setHistory((data as any[]) || []);
  };

  useEffect(() => {
    document.title = "Vidéos Top Sélection — Admin";
  }, []);

  useEffect(() => {
    const textarea = captionRef.current;
    if (!textarea) return;
    textarea.style.height = "auto";
    textarea.style.height = `${textarea.scrollHeight}px`;
  }, [editableCaption]);

  useEffect(() => {
    (async () => {
      if (!user) return setIsAdmin(false);
      const { data } = await supabase.rpc("has_role", { _user_id: user.id, _role: "admin" });
      setIsAdmin(Boolean(data));
    })();
  }, [user]);

  const loadBrief = async () => {
    setLoading(true);
    const today = new Date().toISOString().slice(0, 10);
    const { data, error } = await supabase
      .from("daily_video_briefs")
      .select("*")
      .eq("brief_date", today)
      .maybeSingle();
    if (error) toast({ title: "Erreur", description: error.message, variant: "destructive" });
    if (data) {
      const raw = (data as any).deals;
      const isNewFormat =
        Array.isArray(raw) &&
        raw.length > 0 &&
        raw.every((s: any) => s && s.type === "selection" && Array.isArray(s.deals));
      if (isNewFormat) {
        setBrief(data as unknown as Brief);
        setEditableCaption(`${data.caption}\n\n${data.hashtags}`);
      } else {
        // Vieux format (battle) — on l'ignore, le user devra régénérer
        setBrief(null);
        setEditableCaption("");
      }
    } else {
      setBrief(null);
    }
    setLoading(false);
  };

  useEffect(() => {
    if (isAdmin) {
      loadBrief();
      loadHistory();
    }
  }, [isAdmin]);

  const [refreshingCat, setRefreshingCat] = useState<string | null>(null);
  const [pickerCat, setPickerCat] = useState<{ category: string; label: string; idx: number } | null>(null);
  const [candidates, setCandidates] = useState<Deal[]>([]);
  const [candLoading, setCandLoading] = useState(false);
  const [pickedIds, setPickedIds] = useState<string[]>([]);
  const [savingPicks, setSavingPicks] = useState(false);

  const openPicker = async (idx: number, selection: Selection) => {
    setPickerCat({ category: selection.category, label: selection.label, idx });
    setPickedIds(selection.deals.map((d) => d.id));
    setCandidates([]);
    setCandLoading(true);
    const { data, error } = await supabase.functions.invoke("video-candidates", {
      body: { category: selection.category, limit: 80 },
    });
    if (error) {
      toast({ title: "Erreur chargement candidats", description: error.message, variant: "destructive" });
    } else {
      setCandidates(((data as any)?.candidates as Deal[]) || []);
    }
    setCandLoading(false);
  };

  const togglePick = (id: string) => {
    setPickedIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= 5) {
        toast({ title: "Max 5 produits", description: "Décoches-en un d'abord." });
        return prev;
      }
      return [...prev, id];
    });
  };

  const savePicks = async () => {
    if (!pickerCat) return;
    if (pickedIds.length < 3) {
      toast({ title: "Sélectionne au moins 3 produits", variant: "destructive" });
      return;
    }
    setSavingPicks(true);
    const { error } = await supabase.functions.invoke("save-video-selection", {
      body: { category: pickerCat.category, dealIds: pickedIds },
    });
    if (error) {
      toast({ title: "Erreur sauvegarde", description: error.message, variant: "destructive" });
    } else {
      toast({ title: "Sélection enregistrée ✓" });
      setVideoUrls((prev) => { const n = { ...prev }; delete n[pickerCat.idx]; return n; });
      await loadBrief();
      setPickerCat(null);
    }
    setSavingPicks(false);
  };


  const regenerate = async (shuffle = false, category?: string) => {
    if (category) {
      setRefreshingCat(category);
    } else {
      setLoading(true);
      setVideoUrls({});
    }
    const { error } = await supabase.functions.invoke("prepare-daily-video-brief", {
      body: { shuffle, ...(category ? { category } : {}) },
    });
    if (error) {
      toast({ title: "Erreur", description: error.message, variant: "destructive" });
    } else {
      toast({
        title: category
          ? `Catégorie ${category} rafraîchie 🎲`
          : shuffle ? "Deals rafraîchis 🎲" : "Brief régénéré",
      });
    }
    await loadBrief();
    setRefreshingCat(null);
  };



  const renderSelection = async (idx: number) => {
    if (!brief) return;
    const selection = brief.deals[idx];
    const n = selection.deals.length;
    const perDealSec = Math.min(PER_DEAL_SEC, (MAX_TOTAL_SEC - INTRO - OUTRO) / n);
    const totalSec = INTRO + n * perDealSec + OUTRO;
    applyBgPreset(bgPreset);
    setRenderingIdx(idx);
    setProgress(0);
    setVideoUrls((prev) => { const n = { ...prev }; delete n[idx]; return n; });

    try {
      const canvas = canvasRef.current!;
      canvas.width = W;
      canvas.height = H;
      const ctx = canvas.getContext("2d")!;

      // Préchargement explicite Inter + Playfair via VIDEO_FONT_PRELOAD
      // (sinon fallback Arial = typo générique).
      try {
        await Promise.all(
          VIDEO_FONT_PRELOAD.map((f) => (document as any).fonts?.load(f)),
        );
        await (document as any).fonts?.ready;
      } catch {}


      const [imgs, logos] = await Promise.all([
        Promise.all(selection.deals.map((d) => loadImage(d.image_url))),
        Promise.all(selection.deals.map((d) => getBrandLogo(d.brand))),
      ]);
      const imagesLoaded = imgs.filter(Boolean).length;
      if (imagesLoaded < selection.deals.length) {
        toast({
          title: `⚠️ ${selection.deals.length - imagesLoaded} photo(s) manquante(s)`,
          description: "Placeholder utilisé.",
        });
      }

      const totalFrames = Math.round(totalSec * FPS);
      // captureStream(0) → on pilote nous-mêmes chaque frame avec requestFrame()
      // → AUCUNE frame dupliquée/perdue → zéro saccade à la lecture (mobile inclus)
      const videoStream = (canvas as any).captureStream(0) as MediaStream;
      const videoTrack = videoStream.getVideoTracks()[0] as any;
      const canRequestFrame = typeof videoTrack?.requestFrame === "function";

      // ─── Musique lofi : boucle GAPLESS + crossfade + fade-in/out global ───
      const AC = (window.AudioContext || (window as any).webkitAudioContext);
      const audioCtx: AudioContext = new AC({ sampleRate: 48000 });
      if (audioCtx.state === "suspended") {
        try { await audioCtx.resume(); } catch {}
      }
      const dest = audioCtx.createMediaStreamDestination();
      const masterGain = audioCtx.createGain();
      masterGain.gain.value = 0.0;
      // Léger lowpass pour le grain "lofi"
      const lp = audioCtx.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.value = 8000;
      lp.Q.value = 0.4;
      lp.connect(masterGain);
      masterGain.connect(dest);

      let musicBuffer: AudioBuffer | null = null;
      let musicBlobUrl: string | null = null;
      const scheduledSources: AudioBufferSourceNode[] = [];

      try {
        toast({ title: "🎵 Génération musique lofi…", description: "Quelques secondes…" });
        // fetch() direct : `supabase.functions.invoke()` corrompt les payloads binaires
        // (essaie de parser en JSON/texte) → décodage MP3 impossible.
        const fnUrl = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/generate-lofi-music`;
        const apiKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string;
        const { data: { session } } = await supabase.auth.getSession();
        const authToken = session?.access_token ?? apiKey;
        const musicRes = await fetch(fnUrl, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Accept": "audio/mpeg",
            "apikey": apiKey,
            "Authorization": `Bearer ${authToken}`,
          },
          body: JSON.stringify({
            duration_ms: Math.max(10_000, Math.round(totalSec * 1000)),
          }),
        });
        if (!musicRes.ok) {
          throw new Error(`Music HTTP ${musicRes.status}: ${await musicRes.text().catch(() => "")}`);
        }
        const arrayBuf = await musicRes.arrayBuffer();
        if (arrayBuf.byteLength < 1024) {
          throw new Error(`Music payload too small (${arrayBuf.byteLength}B) — likely not audio`);
        }
        const blob = new Blob([arrayBuf], { type: "audio/mpeg" });
        musicBlobUrl = URL.createObjectURL(blob);
        // Décodage en AudioBuffer → contrôle au sample près
        musicBuffer = await new Promise<AudioBuffer>((resolve, reject) => {
          audioCtx.decodeAudioData(arrayBuf.slice(0), resolve, reject);
        });
        console.log(`🎵 Lofi decoded: ${musicBuffer.duration.toFixed(1)}s, ${arrayBuf.byteLength} bytes`);
      } catch (musicErr) {
        console.error("Music fetch failed", musicErr);
        toast({
          title: "⚠️ Musique indisponible",
          description: (musicErr as Error)?.message?.slice(0, 120) || "Vidéo générée sans son.",
          variant: "destructive",
        });
      }


      // ─── Fade-in (1.5s) / fade-out (1.5s) sur le master ───
      const now0 = audioCtx.currentTime;
      const TARGET_VOL = 0.55;
      const FADE = 1.5;
      masterGain.gain.setValueAtTime(0.0, now0);
      masterGain.gain.linearRampToValueAtTime(TARGET_VOL, now0 + FADE);
      masterGain.gain.setValueAtTime(TARGET_VOL, now0 + Math.max(FADE, totalSec - FADE));
      masterGain.gain.linearRampToValueAtTime(0, now0 + totalSec);

      // ─── Boucle GAPLESS : on schedule des sources qui se chevauchent ───
      // À chaque cycle on lance une nouvelle source CROSSFADE_DUR avant la fin
      // de la précédente, avec rampes opposées → joint inaudible.
      const startMusicLoop = () => {
        if (!musicBuffer) return;
        const dur = musicBuffer.duration;
        const CROSSFADE = Math.min(1.2, dur * 0.15);
        const cycle = Math.max(0.1, dur - CROSSFADE); // espacement entre chaque source
        let when = now0;
        // Combien de cycles pour couvrir totalSec (+ marge)
        const cycles = Math.ceil((totalSec + 1) / cycle) + 1;
        for (let i = 0; i < cycles; i++) {
          if (when > now0 + totalSec) break;
          const src = audioCtx.createBufferSource();
          src.buffer = musicBuffer;
          // Petit gain dédié pour le crossfade local de cette source
          const g = audioCtx.createGain();
          // Fade-in du joint (sauf 1re source qui démarre déjà à plein régime)
          if (i === 0) {
            g.gain.setValueAtTime(1, when);
          } else {
            g.gain.setValueAtTime(0, when);
            g.gain.linearRampToValueAtTime(1, when + CROSSFADE);
          }
          // Fade-out à la fin de la source (sauf dernière qui sera coupée par le master)
          const endAt = when + dur;
          g.gain.setValueAtTime(1, endAt - CROSSFADE);
          g.gain.linearRampToValueAtTime(0, endAt);
          src.connect(g);
          g.connect(lp);
          src.start(when);
          src.stop(endAt + 0.05);
          scheduledSources.push(src);
          when += cycle;
        }
      };


      const stream = new MediaStream([
        ...videoStream.getVideoTracks(),
        ...dest.stream.getAudioTracks(),
      ]);

      const mime = MediaRecorder.isTypeSupported("video/webm;codecs=vp9,opus")
        ? "video/webm;codecs=vp9,opus"
        : MediaRecorder.isTypeSupported("video/webm;codecs=vp8,opus")
        ? "video/webm;codecs=vp8,opus"
        : "video/webm";
      const recorder = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 28_000_000, audioBitsPerSecond: 192_000 });
      const chunks: Blob[] = [];
      recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      const done = new Promise<Blob>((resolve) => {
        recorder.onstop = () => resolve(new Blob(chunks, { type: mime }));
      });

      recorder.start();
      // Démarre la boucle gapless (toutes les sources sont planifiées d'un coup)
      startMusicLoop();
      const start = performance.now();
      const nextRaf = () => new Promise<void>((r) => requestAnimationFrame(() => r()));
      for (let f = 0; f < totalFrames; f++) {
        const t = f / FPS;
        drawSelectionFrame(ctx, t, selection, imgs, totalSec, logos, debugBadge, perDealSec);
        // Pousse EXACTEMENT une frame dans le MediaRecorder pour ce timestamp
        if (canRequestFrame) videoTrack.requestFrame();
        if ((f & 7) === 0) setProgress(Math.round((f / totalFrames) * 100));
        // Cale sur le prochain repaint puis attend si on est en avance
        await nextRaf();
        const target = start + (f / FPS) * 1000;
        const now = performance.now();
        if (target > now) await new Promise((r) => setTimeout(r, target - now));
      }
      await new Promise((r) => setTimeout(r, 200));
      recorder.stop();

      const blob = await done;
      try { scheduledSources.forEach((s) => { try { s.stop(); } catch {} }); } catch {}
      if (musicBlobUrl) URL.revokeObjectURL(musicBlobUrl);
      try { await audioCtx.close(); } catch {}
      const url = URL.createObjectURL(blob);
      setVideoUrls((prev) => ({ ...prev, [idx]: url }));
      setProgress(100);
      toast({ title: `Vidéo ${selection.label} prête !` });

      setUploadingIdx(idx);
      try {
        const filename = `selections/${brief.brief_date}/${selection.category}-${Date.now()}.webm`;
        const { error: upErr } = await supabase.storage
          .from("tiktok-videos")
          .upload(filename, blob, { contentType: "video/webm", upsert: false });
        if (upErr) throw upErr;
        const { data: pub } = supabase.storage.from("tiktok-videos").getPublicUrl(filename);
        await supabase.from("generated_videos" as any).insert({
          brief_date: brief.brief_date,
          category: selection.category,
          label: selection.label,
          storage_path: filename,
          public_url: pub.publicUrl,
          caption: brief.caption,
          hashtags: brief.hashtags,
          size_bytes: blob.size,
          duration_sec: Math.round(totalSec),
          images_loaded: imagesLoaded,
        });
        toast({ title: "Sauvegardée dans le cloud ☁️" });
        loadHistory();
      } catch (e: any) {
        toast({ title: "Sauvegarde cloud échouée", description: e?.message || String(e), variant: "destructive" });
      } finally {
        setUploadingIdx(null);
      }
    } catch (e: any) {
      toast({ title: "Échec du rendu", description: e?.message || String(e), variant: "destructive" });
    } finally {
      setRenderingIdx(null);
    }
  };

  const copyCaption = async () => {
    await navigator.clipboard.writeText(editableCaption);
    toast({ title: "Caption copiée" });
  };

  // ── Preview debug badge (frame statique du 1er deal) ──
  useEffect(() => {
    if (!debugBadge || !brief || !debugCanvasRef.current) return;
    const canvas = debugCanvasRef.current;
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext("2d")!;
    const selection = brief.deals[0];
    if (!selection) return;
    const deal = selection.deals[0];
    if (!deal) return;
    applyBgPreset(bgPreset);
    (async () => {
      const img = await loadImage(deal.image_url);
      const logo = await getBrandLogo(deal.brand);
      const n = selection.deals.length;
      const perDealSec = Math.min(PER_DEAL_SEC, (MAX_TOTAL_SEC - INTRO - OUTRO) / n);
      const totalSec = INTRO + n * perDealSec + OUTRO;
      // Dessine une frame au milieu du 1er deal
      drawSelectionFrame(ctx, INTRO + perDealSec * 0.5, selection, [img], totalSec, [logo], true, perDealSec);
    })();
  }, [debugBadge, brief, bgPreset]);

  if (isAdmin === null) {
    return <div className="p-8 flex justify-center"><Loader2 className="h-6 w-6 animate-spin" /></div>;
  }
  if (!isAdmin) {
    return <div className="p-8 text-center">Accès réservé aux administrateurs.</div>;
  }

  return (
    <main className="admin-video-scroll min-h-[100svh] bg-background text-foreground px-4 pt-4 pb-28 md:p-8 md:pb-12 max-w-6xl mx-auto touch-pan-y">
      <div className="mb-6 flex items-center justify-between">
        <Link to="/admin" className="inline-flex items-center text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="h-4 w-4 mr-1" /> Retour Admin
        </Link>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => regenerate(true)} disabled={loading || renderingIdx !== null}>
            <RefreshCw className={`h-4 w-4 mr-2 ${loading ? "animate-spin" : ""}`} /> Rafraîchir deals
          </Button>
          <Button variant="outline" size="sm" onClick={() => regenerate(false)} disabled={loading || renderingIdx !== null}>
            <RefreshCw className={`h-4 w-4 mr-2 ${loading ? "animate-spin" : ""}`} /> Régénérer briefs
          </Button>
        </div>

      </div>

      <h1 className="text-3xl font-bold mb-2 flex items-center gap-2">
        <Sparkles className="h-7 w-7" /> Top Sélection du jour
      </h1>
      <p className="text-muted-foreground mb-6">
        3 vidéos · une par catégorie · Top 5 produits hype · 9:16
      </p>

      {loading && <div className="flex justify-center py-12"><Loader2 className="h-6 w-6 animate-spin" /></div>}

      {!loading && (!brief || brief.deals.length === 0) && (
        <div className="border rounded-lg p-6 text-center">
          <p className="mb-4">Aucune sélection au nouveau format pour aujourd'hui. Clique sur « Régénérer » pour créer le top 5 par catégorie.</p>
          <Button onClick={() => regenerate(false)}>Régénérer maintenant</Button>
        </div>
      )}

      {!loading && brief && brief.deals.length > 0 && (
        <>
          <div className="border rounded-lg p-4 mb-6">
            <div className="flex items-center justify-between mb-2">
              <h2 className="font-semibold">Caption (utilisable pour tous les posts)</h2>
              <Button size="sm" variant="ghost" onClick={copyCaption}><Copy className="h-4 w-4" /> Copier</Button>
            </div>
            <Textarea
              ref={captionRef}
              value={editableCaption}
              onChange={(e) => setEditableCaption(e.target.value)}
              rows={1}
              className="resize-none overflow-hidden text-sm font-mono leading-relaxed md:min-h-[140px]"
            />
          </div>

          <div className="border rounded-lg p-4 mb-6 flex flex-col gap-4">
            <div className="flex flex-col sm:flex-row sm:items-center gap-3">
              <div className="flex-1">
                <h2 className="font-semibold text-sm">Direction artistique</h2>
                <p className="text-xs text-muted-foreground">
                  Aperçu instantané — clique sur une miniature ou utilise la liste pour les autres ambiances.
                </p>
              </div>
              <Select value={bgPreset} onValueChange={(v) => setBgPreset(v as BgPreset)} disabled={renderingIdx !== null}>
                <SelectTrigger className="w-full sm:w-[260px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="paper">Paper &amp; Ink — éditorial papier</SelectItem>
                  <SelectItem value="adidas">Adidas — geometric &amp; graphic</SelectItem>
                  <SelectItem value="zara">Zara — studio gris clair</SelectItem>
                  <SelectItem value="nike">Nike — athletic, accent orange</SelectItem>
                  <SelectItem value="charcoal">Charcoal — nuit éditoriale</SelectItem>
                  <SelectItem value="ivoire">Ivoire — premium crème</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <StylePreview
              value={bgPreset}
              onChange={(v) => setBgPreset(v)}
              disabled={renderingIdx !== null}
            />
          </div>

          {/* Toggle debug badge */}
          <div className="border rounded-lg p-4 mb-6 flex items-center justify-between">
            <div>
              <h2 className="font-semibold text-sm">Mode debug badge</h2>
              <p className="text-xs text-muted-foreground">
                Affiche luminance, variante et scrim sur le badge prix.
              </p>
            </div>
            <label className="inline-flex items-center cursor-pointer relative">
              <input
                type="checkbox"
                checked={debugBadge}
                onChange={(e) => setDebugBadge(e.target.checked)}
                className="sr-only peer"
              />
              <div className="w-11 h-6 bg-muted rounded-full peer peer-checked:bg-primary peer-focus:ring-2 peer-focus:ring-primary/30 transition-colors" />
              <div className="absolute left-1 top-1 bg-white w-4 h-4 rounded-full transition-transform peer-checked:translate-x-5" />
            </label>
          </div>

          {/* Canvas preview debug */}
          {debugBadge && (
            <div className="mb-6 overflow-auto rounded-lg border bg-black/5 p-2">
              <canvas
                ref={debugCanvasRef}
                style={{ width: 360, height: 640 }}
                className="mx-auto block rounded"
              />
              <p className="text-[10px] text-center text-muted-foreground mt-1">
                Preview frame statique · 1er deal · debug badge ON
              </p>
            </div>
          )}

          <canvas ref={canvasRef} className="hidden" />


          <div className="grid md:grid-cols-3 gap-4">
            {brief.deals.map((selection, idx) => (
              <div key={idx} className="border rounded-lg p-4 flex flex-col">
                <div className="flex items-center gap-2 mb-3">
                  <Sparkles className="h-4 w-4" />
                  <h3 className="font-semibold">{selection.label}</h3>
                  <span className="text-xs text-muted-foreground ml-auto">Top {selection.deals.length}</span>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-7 w-7 p-0"
                    title="Rafraîchir cette catégorie"
                    onClick={() => {
                      setVideoUrls((prev) => { const n = { ...prev }; delete n[idx]; return n; });
                      regenerate(true, selection.category);
                    }}
                    disabled={loading || renderingIdx !== null || refreshingCat !== null}
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${refreshingCat === selection.category ? "animate-spin" : ""}`} />
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-7 w-7 p-0"
                    title="Choisir manuellement les 5 produits"
                    onClick={() => openPicker(idx, selection)}
                    disabled={loading || renderingIdx !== null || refreshingCat !== null}
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </Button>
                </div>


                <div className="grid grid-cols-5 gap-1 mb-3">
                  {selection.deals.map((d, i) => (
                    <div key={i} className="text-center">
                      <div className="aspect-square bg-muted/30 rounded overflow-hidden">
                        <img
                          src={d.image_url}
                          alt=""
                          className="w-full h-full object-contain"
                          loading="lazy"
                        />
                      </div>
                      <div className="text-[9px] font-bold uppercase truncate mt-1">{d.brand}</div>
                      <div className="text-[9px] text-muted-foreground">-{Math.round(Number(d.discount_percent))}%</div>
                    </div>
                  ))}
                </div>

                {renderingIdx === idx && (
                  <div className="mb-2">
                    <div className="h-1.5 bg-muted rounded overflow-hidden">
                      <div className="h-full bg-primary transition-all" style={{ width: `${progress}%` }} />
                    </div>
                    <p className="text-xs text-center mt-1 text-muted-foreground">{progress}%</p>
                  </div>
                )}

                {!videoUrls[idx] && (
                  <Button
                    size="sm"
                    onClick={() => renderSelection(idx)}
                    disabled={renderingIdx !== null}
                    className="w-full"
                  >
                    {renderingIdx === idx ? (
                      <><Loader2 className="h-4 w-4 mr-2 animate-spin" /> Rendu…</>
                    ) : (
                      "🎬 Générer la vidéo"
                    )}
                  </Button>
                )}

                {videoUrls[idx] && (
                  <div className="space-y-2">
                    <video src={videoUrls[idx]} controls className="w-full rounded" />
                    <div className="grid grid-cols-2 gap-2">
                      <Button asChild size="sm" variant="outline">
                        <a href={videoUrls[idx]} download={`top5-${selection.category}-${brief.brief_date}.webm`}>
                          <Download className="h-4 w-4 mr-1" /> WebM
                        </a>
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={async () => {
                          try {
                            const blob = await fetch(videoUrls[idx]).then((r) => r.blob());
                            const file = new File(
                              [blob],
                              `top5-${selection.category}-${brief.brief_date}.webm`,
                              { type: "video/webm" },
                            );
                            const nav: any = navigator;
                            if (nav.canShare && nav.canShare({ files: [file] })) {
                              await nav.share({ files: [file], title: selection.label, text: editableCaption });
                            } else {
                              await navigator.clipboard.writeText(editableCaption);
                              toast({ title: "Partage natif indisponible", description: "Caption copiée." });
                            }
                          } catch (e: any) {
                            if (e?.name !== "AbortError") {
                              toast({ title: "Échec partage", description: e?.message || String(e), variant: "destructive" });
                            }
                          }
                        }}
                      >
                        <Share2 className="h-4 w-4 mr-1" /> Partager
                      </Button>
                    </div>
                    <p className="text-[10px] text-muted-foreground text-center">
                      {uploadingIdx === idx ? (
                        <span className="inline-flex items-center gap-1"><Cloud className="h-3 w-3 animate-pulse" /> Sauvegarde cloud…</span>
                      ) : (
                        <>Sauvegardée · MP4 via <a href="https://cloudconvert.com/webm-to-mp4" target="_blank" rel="noreferrer" className="underline">cloudconvert</a></>
                      )}
                    </p>
                  </div>
                )}
              </div>
            ))}
          </div>

          <p className="text-xs text-muted-foreground text-center mt-6">
            Format .webm — accepté par TikTok et Instagram. Sinon convertis en .mp4 via cloudconvert.com
          </p>
        </>
      )}

      <div className="mt-12 border-t pt-8 hidden md:block">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-2xl font-bold flex items-center gap-2">
            <History className="h-6 w-6" /> Historique
          </h2>
          <Link
            to="/admin/video/historique"
            className="text-sm text-muted-foreground hover:text-foreground underline"
          >
            Voir tout →
          </Link>
        </div>
        <VideoHistory limit={12} compact />
      </div>

      <Dialog open={!!pickerCat} onOpenChange={(o) => !o && !savingPicks && setPickerCat(null)}>
        <DialogContent className="max-w-5xl max-h-[90vh] flex flex-col">
          <DialogHeader>
            <DialogTitle>
              Choisir les produits — {pickerCat?.label}
              <span className="ml-3 text-sm font-normal text-muted-foreground">
                {pickedIds.length}/5 sélectionnés
              </span>
            </DialogTitle>
          </DialogHeader>

          <div className="flex-1 overflow-y-auto -mx-6 px-6">
            {candLoading ? (
              <div className="flex justify-center py-12">
                <Loader2 className="h-6 w-6 animate-spin" />
              </div>
            ) : candidates.length === 0 ? (
              <p className="text-center text-muted-foreground py-12">Aucun candidat disponible.</p>
            ) : (
              <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-3">
                {candidates.map((d) => {
                  const idx = pickedIds.indexOf(d.id);
                  const picked = idx !== -1;
                  return (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => togglePick(d.id)}
                      className={`relative text-left border rounded-lg overflow-hidden transition-all ${
                        picked
                          ? "border-primary ring-2 ring-primary"
                          : "border-border hover:border-foreground/30"
                      }`}
                    >
                      <div className="aspect-square bg-muted/30 relative">
                        <img src={d.image_url} alt={d.title} className="w-full h-full object-contain" loading="lazy" />
                        {picked && (
                          <div className="absolute top-1.5 right-1.5 h-6 w-6 rounded-full bg-primary text-primary-foreground flex items-center justify-center text-xs font-bold">
                            {idx + 1}
                          </div>
                        )}
                      </div>
                      <div className="p-2">
                        <div className="text-[10px] font-bold uppercase truncate">{d.brand}</div>
                        <div className="text-[10px] text-muted-foreground truncate">{d.title}</div>
                        <div className="flex justify-between text-[10px] mt-1">
                          <span className="font-semibold">{Math.round(Number(d.sale_price))} €</span>
                          <span className="text-muted-foreground">-{Math.round(Number(d.discount_percent))}%</span>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setPickerCat(null)} disabled={savingPicks}>
              Annuler
            </Button>
            <Button onClick={savePicks} disabled={savingPicks || pickedIds.length < 3}>
              {savingPicks ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Check className="h-4 w-4 mr-2" />}
              Enregistrer ({pickedIds.length})
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </main>
  );
}
