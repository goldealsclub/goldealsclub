// Catalogue servi aux visiteurs (/deals.json) en version compacte.
//
// Pourquoi : chaque visiteur télécharge tout le catalogue. À 18 000 offres, le fichier
// complet pèse ~1,9 Mo compressé par visite, ce qui a mené le quota gratuit de
// transfert Vercel (100 Go/mois) à 90 % le 11/12/2026.
//
// Le dépôt garde public/deals.json COMPLET (scripts, vidéos, historique, IndexNow).
// Seule la copie servie par Vercel (dist/deals.json) est compactée, au build, par
// scripts/compact-deals.mjs, APRÈS les pages SEO. Le site la remet en forme avec
// expandDeal() : ce que voit le visiteur ne change pas.
//
// Ce qui est retiré :
//   - les champs à valeur par défaut (source « awin », devise EUR, saved, popularity,
//     dates de promo nulles) et ceux qui se recalculent (libellé du genre, remise,
//     niveau, flammes, super deal) quand ils valent exactement la valeur recalculée ;
//   - le lien affilié Awin quand il se déduit de l'identifiant, et l'adresse marchande
//     quand le lien affilié existe (le site n'utilise l'adresse marchande qu'en secours) ;
//   - l'enveloppe images2.productserve.com des images : le site la retirait déjà au
//     chargement (upgradeImageUrl), on sert directement l'image finale ;
//   - les doublons que le site écartait déjà (même boutique, même image).

export const AWIN_PUBLISHER_ID = "2806680";

/** Upgrade Nike/Adidas thumbnail URLs to high-res, fix JD Sports framing,
 *  and repair Sport Outlet's productserve.com proxy (returns 403 → fallback to sportspar direct). */
export function upgradeImageUrl(url) {
  // Awin's images2.productserve.com proxy returns 403 on hotlink for many merchants.
  // Always extract the upstream URL and prefer the direct CDN (sportspar, blazimg, shopify, etc.).
  if (url.includes("productserve.com")) {
    try {
      const u = new URL(url);
      let upstream = decodeURIComponent(u.searchParams.get("url") || "")
        .replace(/^ssl:/, "https://")
        .replace(/^http:/, "https:");
      if (upstream && !upstream.startsWith("http")) upstream = "https://" + upstream.replace(/^\/+/, "");
      // sportspar: rewrite any size suffix (_1200x, _200x200, …) to a guaranteed _600x600 variant.
      const m = upstream.match(/sportspar\.de\/media\/image\/([0-9a-f]{2})\/([0-9a-f]{2})\/([0-9a-f]{2})\/([^?"'\s]+?)(?:_\d+x\d*)?\.(jpg|jpeg|png|webp)/i);
      if (m) {
        const [, a, b, c, name, ext] = m;
        return `https://www.sportspar.de/media/image/${a}/${b}/${c}/${name}_600x600.${ext}`;
      }
      // blazimg / shopify / other CDNs: returning the direct upstream is faster and avoids the 403 proxy.
      return upstream || url;
    } catch {
      return url;
    }
  }
  if (url.includes("static.nike.com") && url.includes("t_PDP_144")) {
    return url.replace("t_PDP_144_v1", "t_PDP_864_v1");
  }
  if (url.includes("assets.adidas.com") && url.includes("w_600")) {
    return url.replace("w_600", "w_960");
  }
  if (url.includes("amplience.net")) {
    return url;
  }
  if (url.includes("asset.snipes.com")) {
    return url
      .replace(/w_\d+/, "w_800")
      .replace(/h_\d+/, "h_800")
      .replace("c_pad", "c_fill")
      .replace(/,bo_\d+px_solid_rgb:[a-fA-F0-9]+/, "")
      .replace(/,b_rgb:[a-fA-F0-9]+/, "");
  }
  return url;
}

const AWIN_ID = /^awin-(\d+)-(.+)$/;

/** Lien affilié Awin standard déduit de l'identifiant « awin-<annonceur>-<produit> ». */
export function awinLinkFromId(id) {
  const m = AWIN_ID.exec(id || "");
  return m ? `https://www.awin1.com/pclick.php?p=${m[2]}&a=${AWIN_PUBLISHER_ID}&m=${m[1]}` : null;
}

const GENDER_LABELS = { homme: "Homme", femme: "Femme", enfant: "Enfant", unisexe: "Unisexe" };

function remise(d) {
  const o = Number(d.original_price);
  const s = Number(d.sale_price);
  return Number.isFinite(o) && Number.isFinite(s) && o > s && s > 0 ? Math.round(((o - s) / o) * 100) : null;
}

function niveau(pct) {
  if (pct === null) return null;
  if (pct >= 50) return { deal_level: "hot-deal", flame_count: 3 };
  if (pct >= 30) return { deal_level: "bon-deal", flame_count: 2 };
  return { deal_level: "promo-normale", flame_count: 1 };
}

/**
 * Remet une offre compacte dans sa forme complète (champs par défaut et recalculés).
 * Sans effet sur une offre déjà complète : on ne remplit que les champs absents.
 */
export function expandDeal(d) {
  if (!d || typeof d !== "object") return d;
  const out = { ...d };
  if (!("source" in out)) out.source = AWIN_ID.test(out.id || "") ? "awin" : "";
  if (!("currency" in out)) out.currency = "EUR";
  if (!("saved" in out)) out.saved = false;
  if (!("popularity" in out)) out.popularity = 0;
  if (!("promo_start_date" in out)) out.promo_start_date = null;
  if (!("promo_end_date" in out)) out.promo_end_date = null;
  if (!("affiliate_url" in out)) out.affiliate_url = awinLinkFromId(out.id);
  if (!("product_url" in out)) out.product_url = out.affiliate_url || "";
  if (!("gender_label" in out) && out.gender in GENDER_LABELS) out.gender_label = GENDER_LABELS[out.gender];
  if (!("discount_percent" in out)) out.discount_percent = remise(out);
  const n = niveau(out.discount_percent ?? null);
  if (!("deal_level" in out) && n) out.deal_level = n.deal_level;
  if (!("flame_count" in out) && n) out.flame_count = n.flame_count;
  if (!("is_super_deal" in out)) out.is_super_deal = out.deal_level === "hot-deal";
  return out;
}

/** Remet tout un catalogue (compact ou complet) dans sa forme complète. */
export function expandDeals(list) {
  return Array.isArray(list) ? list.map(expandDeal) : [];
}

/**
 * Version compacte d'un catalogue complet. Les offres gardées, leur ordre, et ce
 * qu'affiche le site après normalizeDeals() (src/lib/data.ts) sont identiques.
 */
export function compactDeals(list) {
  const isValid = (d) => {
    const img = String(d?.image_url || "").trim();
    const s = Number(d?.sale_price);
    return !!img && Number.isFinite(s) && s > 0;
  };
  const key = (d, img) => `${String(d.merchant || "").toLowerCase().trim()}|img:${String(img || "").trim()}`;

  // 1. Doublons : le site garde la première offre par (boutique, image), avant tout autre filtre.
  const seen = new Set();
  const uniques = [];
  for (const d of list || []) {
    if (!isValid(d)) continue;
    const k = key(d, d.image_url);
    if (seen.has(k)) continue;
    seen.add(k);
    uniques.push(d);
  }
  // 2. Le site n'affiche pas les articles sans vrai prix barré.
  const gardes = uniques.filter((d) => {
    const o = Number(d.original_price);
    return Number.isFinite(o) && o > Number(d.sale_price);
  });

  // 3. Images : on sert l'image finale quand c'est sans risque (même rendu, pas de
  //    nouveau doublon côté site), sinon l'adresse d'origine.
  const servies = new Set();
  return gardes.map((d) => {
    const out = {};
    for (const [k, v] of Object.entries(d)) {
      if (k === "source" && v === "awin") continue;
      if (k === "currency" && v === "EUR") continue;
      if (k === "saved" && v === false) continue;
      if (k === "popularity" && v === 0) continue;
      if ((k === "promo_start_date" || k === "promo_end_date") && v === null) continue;
      out[k] = v;
    }
    if (!("source" in d)) out.source = "";

    const img = String(d.image_url).trim();
    const finale = upgradeImageUrl(img);
    const kFinale = key(d, finale);
    if (finale !== img && upgradeImageUrl(finale) === finale && !seen.has(kFinale) && !servies.has(kFinale)) {
      out.image_url = finale;
      servies.add(kFinale);
    } else {
      servies.add(key(d, d.image_url));
    }

    if (d.affiliate_url && d.affiliate_url === awinLinkFromId(d.id)) delete out.affiliate_url;
    if (d.affiliate_url && d.product_url !== undefined) {
      // Le site n'utilise l'adresse marchande qu'à défaut de lien affilié.
      delete out.product_url;
    }
    if (d.gender_label !== undefined && d.gender_label === GENDER_LABELS[d.gender]) delete out.gender_label;
    const pct = remise(d);
    if (d.discount_percent !== undefined && d.discount_percent === pct) delete out.discount_percent;
    const n = niveau(d.discount_percent ?? null);
    if (n && d.deal_level === n.deal_level) delete out.deal_level;
    if (n && d.flame_count === n.flame_count) delete out.flame_count;
    const lvl = out.deal_level ?? n?.deal_level;
    if (d.is_super_deal === (lvl === "hot-deal")) delete out.is_super_deal;
    return out;
  });
}

/**
 * Autre taille officielle de LA MÊME photo, quand le fichier d'origine a disparu du CDN (02/01/2027) :
 * blazimg « …_1200x.webp » → « …_2000x2000.webp » ; Dr. Martens « drmartens/31060362.80 » →
 * « drmartens/NX_31060362.80 ». Jamais une autre photo, un autre produit ou un autre coloris.
 * Même règle que scripts/sante-images.py (qui répare le catalogue chaque nuit).
 */
export function varianteImage(url) {
  const u = String(url || "");
  if (/cdn\.blazimg\.com\/.*_1200x\.\w+(\?.*)?$/.test(u)) return u.replace(/_1200x(\.\w+)(\?.*)?$/, "_2000x2000$1");
  const m = /(amplience\.net\/i\/drmartens\/)(\d)/.exec(u);
  if (m) return u.slice(0, m.index + m[1].length) + "NX_" + u.slice(m.index + m[1].length);
  return null;
}
