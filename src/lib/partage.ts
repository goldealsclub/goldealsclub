// Partage d'un bon plan (02/01/2027) : message, adresses et applications.
//
// Le lien partagé est TOUJOURS la fiche publique Goldeals Club (jamais le lien marchand) :
// le destinataire découvre l'offre sur le site puis passe chez la boutique par le lien affilié.
// Paramètres de campagne sans donnée personnelle : utm_source=partage, utm_medium=<application>.
// Aucun clic marchand, aucun envoi automatique, aucun accès aux contacts.
import { SITE } from "@/lib/seo-text.js";
import { nomBoutique } from "@/lib/boutiques";

export interface OffrePartagee {
  id: string;
  title: string;
  brand?: string | null;
  merchant?: string | null;
  sale_price?: number | null;
  original_price?: number | null;
  discount_percent?: number | null;
  currency?: string | null;
  image_url?: string | null;
  category?: string | null;
}

export type Langue = "fr" | "en" | "es";

/** Adresse publique complète d'une page du site. */
export function adressePublique(url: string): string {
  if (/^https?:\/\//i.test(url)) return url;
  return `${SITE}${url.startsWith("/") ? "" : "/"}${url}`;
}

/** Lien de partage : fiche publique + paramètres de campagne (application utilisée). */
export function lienPartage(chemin: string, canal: string): string {
  const u = new URL(adressePublique(chemin));
  u.searchParams.set("utm_source", "partage");
  u.searchParams.set("utm_medium", canal.replace(/[^a-z0-9_-]/gi, "").toLowerCase().slice(0, 20) || "lien");
  u.searchParams.set("utm_campaign", "bon_plan");
  return u.toString();
}

const prix = (v: number, devise = "EUR", lang: Langue = "fr") => {
  const loc = lang === "en" ? "en-GB" : lang === "es" ? "es-ES" : "fr-FR";
  const entier = Math.abs(v - Math.round(v)) < 0.005;
  return new Intl.NumberFormat(loc, { style: "currency", currency: devise || "EUR", minimumFractionDigits: entier ? 0 : 2, maximumFractionDigits: 2 }).format(v).replace(/[\u00a0\u202f]/g, " ");
};

const EMOJI: Record<string, string> = { sneakers: "👟", vestes: "🧥", hoodies: "🧥", "t-shirts": "👕", pantalons: "👖", accessoires: "🧢" };

/** Nom complet sans répéter la marque (« New Balance » + « New Balance 2010 » → « New Balance 2010 »). */
export function nomProduit(o: OffrePartagee): string {
  const marque = String(o.brand || "").trim();
  const titre = String(o.title || "").trim();
  if (!marque) return titre;
  if (titre.toLowerCase().includes(marque.toLowerCase())) return titre;
  return `${marque} ${titre}`;
}

const TEXTES = {
  fr: { accroche: "🔥 Regarde ce bon plan !", auLieuDe: "au lieu de", chez: "chez", decouvert: "Découvert sur Goldeals Club 👇", sujet: "Un bon plan pour toi" },
  en: { accroche: "🔥 Check out this deal!", auLieuDe: "instead of", chez: "at", decouvert: "Found on Goldeals Club 👇", sujet: "A deal for you" },
  es: { accroche: "🔥 ¡Mira esta oferta!", auLieuDe: "en lugar de", chez: "en", decouvert: "Descubierto en Goldeals Club 👇", sujet: "Una oferta para ti" },
};

/**
 * Message prêt à envoyer, d'après les données réelles de l'offre (jamais de prix, de remise,
 * de disponibilité ni de code inventés : une ligne absente si l'information manque).
 */
export function messagePartage(o: OffrePartagee, lien: string, lang: Langue = "fr"): string {
  const t = TEXTES[lang] || TEXTES.fr;
  const lignes = [t.accroche, ""];
  lignes.push(`${EMOJI[String(o.category || "")] || "🛍️"} ${nomProduit(o)}`);
  const s = Number(o.sale_price);
  const a = Number(o.original_price);
  if (Number.isFinite(s) && s > 0) {
    lignes.push(Number.isFinite(a) && a > s ? `💰 ${prix(s, o.currency || "EUR", lang)} ${t.auLieuDe} ${prix(a, o.currency || "EUR", lang)}` : `💰 ${prix(s, o.currency || "EUR", lang)}`);
  }
  const remise = Number.isFinite(a) && a > s && s > 0 ? Math.round(((a - s) / a) * 100) : null;
  const boutique = o.merchant ? nomBoutique(o.merchant) : "";
  if (remise && boutique) lignes.push(`🏷️ −${remise} % ${t.chez} ${boutique}`);
  else if (remise) lignes.push(`🏷️ −${remise} %`);
  else if (boutique) lignes.push(`🏷️ ${t.chez} ${boutique}`);
  lignes.push("", t.decouvert, lien);
  return lignes.join("\n");
}

export const sujetPartage = (o: OffrePartagee, lang: Langue = "fr") => `${(TEXTES[lang] || TEXTES.fr).sujet} : ${nomProduit(o)}`;

export const estMobile = () => typeof navigator !== "undefined" && /android|iphone|ipad|ipod|mobile/i.test(navigator.userAgent || "");
export const estApple = () => typeof navigator !== "undefined" && /iphone|ipad|ipod|macintosh/i.test(navigator.userAgent || "");

/**
 * Applications de partage. `adresse` : lien officiel de partage (ouvre l'application avec le
 * message prérempli, l'utilisateur choisit son destinataire et envoie lui-même). `copier` : pas
 * de partage direct fiable depuis un navigateur : le message est copié, puis l'application est
 * ouverte quand une adresse officielle existe (l'utilisateur colle le message).
 */
export interface Canal {
  id: string;
  nom: string;
  groupe: "prive" | "public";
  adresse?: (p: { lien: string; message: string; sujet: string; image?: string; titre: string }) => string;
  copier?: { ouvrir?: () => string | null; consigne: string };
  visible?: () => boolean;
}

export const CANAUX: Canal[] = [
  { id: "whatsapp", nom: "WhatsApp", groupe: "prive", adresse: ({ message }) => `https://wa.me/?text=${encodeURIComponent(message)}` },
  {
    id: "messenger", nom: "Messenger", groupe: "prive",
    // Pas de lien de partage Messenger officiel sans identifiant d'application Facebook : message copié, puis Messenger ouvert.
    copier: { ouvrir: () => (estMobile() ? "https://m.me/" : "https://www.messenger.com/"), consigne: "Message copié : choisissez la conversation puis collez-le dans Messenger." },
  },
  { id: "sms", nom: "SMS", groupe: "prive", adresse: ({ message }) => `sms:?&body=${encodeURIComponent(message)}`, visible: () => estMobile() && !estApple() },
  { id: "imessage", nom: "iMessage", groupe: "prive", adresse: ({ message }) => `sms:&body=${encodeURIComponent(message)}`, visible: () => estApple() && estMobile() },
  { id: "telegram", nom: "Telegram", groupe: "prive", adresse: ({ lien, message }) => `https://t.me/share/url?url=${encodeURIComponent(lien)}&text=${encodeURIComponent(message.replace(lien, "").trim())}` },
  { id: "email", nom: "E-mail", groupe: "prive", adresse: ({ message, sujet }) => `mailto:?subject=${encodeURIComponent(sujet)}&body=${encodeURIComponent(message)}` },
  { id: "instagram", nom: "Instagram", groupe: "prive", copier: { ouvrir: () => "https://www.instagram.com/direct/inbox/", consigne: "Message copié : collez-le dans une conversation Instagram." } },
  // Snapchat : lien officiel du « Creative Kit » web (partage d'une adresse).
  { id: "snapchat", nom: "Snapchat", groupe: "prive", adresse: ({ lien }) => `https://www.snapchat.com/scan?attachmentUrl=${encodeURIComponent(lien)}` },
  { id: "signal", nom: "Signal", groupe: "prive", copier: { ouvrir: () => null, consigne: "Message copié : collez-le dans une conversation Signal." }, visible: () => estMobile() },
  { id: "discord", nom: "Discord", groupe: "prive", copier: { ouvrir: () => "https://discord.com/channels/@me", consigne: "Message copié : collez-le dans une conversation Discord." } },
  { id: "facebook", nom: "Facebook", groupe: "public", adresse: ({ lien }) => `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(lien)}` },
  { id: "x", nom: "X", groupe: "public", adresse: ({ lien, message }) => `https://x.com/intent/post?url=${encodeURIComponent(lien)}&text=${encodeURIComponent(message.replace(lien, "").replace(/\n{2,}/g, "\n").trim())}` },
  { id: "pinterest", nom: "Pinterest", groupe: "public", adresse: ({ lien, image, titre }) => `https://www.pinterest.com/pin/create/button/?url=${encodeURIComponent(lien)}${image ? `&media=${encodeURIComponent(image)}` : ""}&description=${encodeURIComponent(titre)}` },
];
