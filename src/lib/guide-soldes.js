// Guide des soldes (page /soldes) : questions fréquentes, affichées sur le site et dans la
// page pré-générée pour Google (avec les données structurées FAQPage). Partagé par
// src/pages/SelectionPage.tsx et scripts/prerender-seo.mjs.
// Règles citées (fiche « Soldes » et article L.112-1-1 du code de la consommation, DGCCRF) :
// prix de référence = prix le plus bas des 30 jours précédant la réduction ; articles soldés
// proposés à la vente depuis au moins un mois ; garanties inchangées pendant les soldes.
import { soldesEnCours, prochainesSoldes, dateLongue } from "./calendrier-promos.js";

const nom = (p) => `soldes d'${p.saison === "hiver" ? "hiver" : "été"} ${p.annee}`;

export function faqSoldes(date = new Date()) {
  const enCours = soldesEnCours(date);
  const p = enCours || prochainesSoldes(date);
  return [
    {
      q: `Quand commencent les ${nom(p)} ?`,
      r: enCours
        ? `Les ${nom(p)} ont commencé le ${dateLongue(p.debut)} à 8 h et se terminent le ${dateLongue(p.fin)} (dates de la France métropolitaine). Les plus grosses démarques partent souvent dès les premiers jours.`
        : `Les ${nom(p)} commencent le ${dateLongue(p.debut)} à 8 h et se terminent le ${dateLongue(p.fin)} (dates de la France métropolitaine). Avant cette date, les boutiques proposent déjà des promotions et des ventes privées, que vous retrouvez sur cette page.`,
    },
    {
      q: "Comment savoir si une remise est vraie ?",
      r: "Depuis 2022, une boutique qui annonce une réduction doit la calculer à partir du prix le plus bas qu'elle a pratiqué pendant les 30 jours précédents. Chez Goldeals Club, nous relevons les prix de chaque offre chaque nuit : le badge « Prix le plus bas depuis N jours » signale un prix qui vient vraiment de baisser, et les prix barrés incohérents sont corrigés ou retirés.",
    },
    {
      q: "Les articles soldés sont-ils de vrais articles de la collection ?",
      r: "Oui : un article annoncé comme soldé doit avoir été proposé à la vente par la boutique depuis au moins un mois avant le début des soldes. Les garanties restent les mêmes qu'en temps normal : une boutique ne peut pas les limiter parce qu'un article est soldé.",
    },
    {
      q: "Comment trouver les promos dans ma taille ?",
      r: "Utilisez le filtre « Taille » et enregistrez vos tailles : les offres disponibles dans votre pointure ou votre taille exacte passent en tête et sont signalées par « Dispo en ». Vous pouvez aussi activer l'alerte soldes pour recevoir le matin des soldes une sélection dans votre taille et vos marques.",
    },
    {
      q: "Où se fait l'achat, et comment retourner un article ?",
      r: "L'achat se fait directement sur le site de la boutique partenaire (Snipes, JD Sports, Citadium, Blue Tomato…), aux conditions de livraison et de retour de cette boutique. Pour un achat en ligne, vous disposez en principe d'un délai de rétractation de 14 jours, soldes compris : vérifiez les conditions de la boutique avant de commander.",
    },
    {
      q: "Comment être prévenu d'une baisse de prix ?",
      r: "Sur la fiche d'un article, touchez « Prévenir si le prix baisse » et laissez votre e-mail : nous vérifions le prix chaque nuit et vous écrivons s'il baisse d'au moins 5 %. Les meilleurs bons plans du jour sont aussi publiés en direct sur notre canal Telegram.",
    },
  ];
}

export const faqJsonLd = (items) => ({
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: items.map((x) => ({ "@type": "Question", name: x.q, acceptedAnswer: { "@type": "Answer", text: x.r } })),
});
