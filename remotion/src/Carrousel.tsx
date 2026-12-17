/**
 * Carrousel photo (Instagram / Facebook / TikTok mode photo) : une image par article
 * de la vidéo du jour, au format 4:5 (1080 × 1350), dans le style « zara » des vidéos.
 *
 * Chaque image porte le numéro de l'article, son prix, sa remise et le lien où le
 * retrouver. Sur Instagram et TikTok les liens ne sont pas cliquables : l'image
 * renvoie à la page « Vu en vidéo » (lien en bio) ; sur Facebook et Telegram, chaque
 * photo peut avoir son propre lien cliquable dans sa légende.
 *
 * Aperçu seulement (17/12/2026) : rien n'est publié tant que Goldy n'a pas validé.
 */
import React from "react";
import { AbsoluteFill, Img } from "remotion";
import { deals, edition } from "./data";
import { StyleProvider, useStyle } from "./lib/style-context";

export type CarrouselProps = {
  /** 0 à 4 : l'article montré sur cette image */
  index: number;
  /** Lien imprimé sur l'image, sans « https:// » */
  lien?: string;
  /** Format carré 1080 × 1080 (cartes du carrousel Facebook, où chaque carte a son lien cliquable) */
  carre?: boolean;
  /** Chiffres du catalogue du jour pour la dernière image (index = nombre d'articles) */
  stats?: { offres: number; boutiques: number; marques: number };
};

/** Arrondi vers le bas, pour ne jamais annoncer plus que la réalité (13 547 → « 13 500 »). */
const environ = (n: number, pas: number) => (Math.floor(n / pas) * pas).toLocaleString("fr-FR");

/**
 * Dernière image : le principe du site et pourquoi lui faire confiance.
 * Uniquement des faits vérifiables (17/12/2026) :
 *  - boutiques officielles partenaires, contrôlées avant d'entrer (scripts/verification-boutiques.py) ;
 *  - prix et prix barrés contrôlés chaque nuit (scripts/verification-remises, catalogue quotidien) ;
 *  - commande, paiement, livraison et retours sur le site de la boutique ;
 *  - même prix qu'en direct : la boutique verse une commission à Goldeals Club.
 */
const Principe: React.FC<{ stats?: CarrouselProps["stats"]; lien: string; carre?: boolean }> = ({ stats, lien, carre }) => {
  const s = useStyle();
  const bg = `linear-gradient(180deg, ${s.paper} 0%, ${s.paperDeep} 100%)`;
  // Carré (carte Facebook) : même contenu, plus serré, sans barre de lien (la carte est le lien).
  const Y = carre
    ? { titre: 112, titreTaille: 52, points: 330, ecart: 34, pointTaille: 32, texteTaille: 24, stats: 930 }
    : { titre: 130, titreTaille: 62, points: 410, ecart: 34, pointTaille: 32, texteTaille: 25, stats: 990 };
  const points = [
    ["Boutiques officielles uniquement", "Chaque boutique partenaire est vérifiée avant d'apparaître sur le site."],
    ["Prix vérifiés chaque nuit", "Prix et prix barrés sont contrôlés : les fausses remises sont corrigées ou retirées."],
    ["Tu commandes chez la boutique", "Paiement, livraison et retours se font sur son site, comme d'habitude."],
    ["0 € de plus pour toi", "Même prix qu'en direct : c'est la boutique qui nous verse une commission."],
  ];
  return (
    <AbsoluteFill style={{ background: bg, color: s.ink }}>
      <div style={{
        position: "absolute", top: 56, left: 64, right: 64,
        fontFamily: s.fonts.body, fontWeight: 500, fontSize: 22, color: s.inkSoft, letterSpacing: 8, textTransform: "uppercase",
      }}>Goldeals Club · le principe</div>
      <div style={{
        position: "absolute", top: Y.titre, left: 64, right: 64,
        fontFamily: s.fonts.display, fontWeight: 500, fontSize: Y.titreTaille, lineHeight: 1.1,
      }}>Les vraies promos des boutiques officielles, réunies au même endroit.</div>

      <div style={{ position: "absolute", top: Y.points, left: 64, right: 64, display: "flex", flexDirection: "column", gap: Y.ecart }}>
        {points.map(([titre, texte], i) => (
          <div key={i} style={{ display: "flex", gap: 26, alignItems: "flex-start" }}>
            <div style={{
              flex: "0 0 56px", height: 56, borderRadius: 28, background: s.ink, color: s.paper,
              display: "flex", alignItems: "center", justifyContent: "center",
              fontFamily: s.fonts.body, fontWeight: 600, fontSize: 28,
            }}>✓</div>
            <div>
              <div style={{ fontFamily: s.fonts.body, fontWeight: 600, fontSize: Y.pointTaille, lineHeight: 1.2 }}>{titre}</div>
              <div style={{ fontFamily: s.fonts.body, fontSize: Y.texteTaille, lineHeight: 1.35, color: s.inkSoft, marginTop: 6 }}>{texte}</div>
            </div>
          </div>
        ))}
      </div>

      {stats && stats.offres > 0 && (
        <div style={{
          position: "absolute", top: Y.stats, left: 64, right: 64, textAlign: "center",
          fontFamily: s.fonts.kinetic, fontSize: 24, letterSpacing: 4, color: s.ink, textTransform: "uppercase",
        }}>
          {environ(stats.offres, 100)} promos · {stats.boutiques} boutiques · {environ(stats.marques, 10)} marques
        </div>
      )}

      {!carre && <div style={{
        position: "absolute", bottom: 52, left: 64, right: 64,
        display: "flex", justifyContent: "space-between", alignItems: "center",
        borderTop: `1px solid ${s.inkSoft}`, paddingTop: 22,
        fontFamily: s.fonts.body, fontSize: 24, letterSpacing: 2,
      }}>
        <span>🔗 <b>{lien}</b></span>
        <span style={{ color: s.inkSoft }}>lien en bio</span>
      </div>}
    </AbsoluteFill>
  );
};

const prix = (n: number) =>
  `${Number(n).toLocaleString("fr-FR", { minimumFractionDigits: Number.isInteger(Number(n)) ? 0 : 2, maximumFractionDigits: 2 })} €`;

const Slide: React.FC<CarrouselProps> = ({ index, lien, carre, stats }) => {
  const s = useStyle();
  if (index >= deals.length) return <Principe stats={stats} lien={lien || "goldealsclub.com"} carre={carre} />;
  const deal = deals[Math.max(0, Math.min(deals.length - 1, index))];
  const total = deals.length;
  const remise = deal.originalPrice > deal.salePrice
    ? Math.round((1 - deal.salePrice / deal.originalPrice) * 100) : 0;
  const bg = `linear-gradient(180deg, ${s.paper} 0%, ${s.paperDeep} 100%)`;
  const adresse = lien || "goldealsclub.com";
  // Positions verticales : 4:5 (Instagram) ou carré (Facebook, sans barre de lien : la carte est cliquable).
  const Y = carre
    ? { tete: 44, remise: 98, produit: 140, hProduit: 520, texte: 680, prix: 850, suivant: 640, prixTaille: 96 }
    : { tete: 56, remise: 120, produit: 170, hProduit: 640, texte: 840, prix: 1020, suivant: 790, prixTaille: 110 };

  return (
    <AbsoluteFill style={{ background: bg, color: s.ink }}>
      {/* En-tête : sélection du jour + numéro */}
      <div style={{
        position: "absolute", top: Y.tete, left: 64, right: 64,
        display: "flex", justifyContent: "space-between", alignItems: "center",
        fontFamily: s.fonts.body, fontWeight: 500, fontSize: 22, color: s.inkSoft, letterSpacing: 8,
        textTransform: "uppercase",
      }}>
        <span>{edition} du jour</span>
        <span style={{ fontFamily: s.fonts.kinetic, letterSpacing: 6 }}>
          {String(index + 1).padStart(2, "0")} — {String(total).padStart(2, "0")}
        </span>
      </div>

      {/* Remise */}
      {remise > 0 && (
        <div style={{
          position: "absolute", top: Y.remise, left: 64,
          background: s.ink, color: s.paper, padding: "10px 18px",
          fontFamily: s.fonts.body, fontWeight: 600, fontSize: 30, letterSpacing: 2,
        }}>-{remise} %</div>
      )}

      {/* Produit */}
      <div style={{
        position: "absolute", top: Y.produit, left: 80, right: 80, height: Y.hProduit,
        display: "flex", alignItems: "center", justifyContent: "center",
        filter: "drop-shadow(0 40px 30px rgba(0,0,0,0.16))",
      }}>
        <Img src={deal.imageUrl} style={{ maxWidth: "92%", maxHeight: "100%", width: "auto", height: "auto", objectFit: "contain" }} />
      </div>

      {/* Marque et titre (2 lignes au plus), puis prix à hauteur fixe sur toutes les images */}
      <div style={{ position: "absolute", top: Y.texte, left: 64, right: 64, textAlign: "center" }}>
        <div style={{
          fontFamily: s.fonts.body, fontWeight: 500, fontSize: 22, color: s.inkSoft, letterSpacing: 8,
          textTransform: "uppercase",
        }}>{deal.brand}</div>
        <div style={{
          marginTop: 14, fontFamily: s.fonts.display, fontWeight: 500, fontSize: deal.title.length > 34 ? 42 : 50, lineHeight: 1.1,
          display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden",
        }}>
          {deal.title}
        </div>
      </div>
      <div style={{
        position: "absolute", top: Y.prix, left: 64, right: 64,
        display: "flex", justifyContent: "center", alignItems: "baseline", gap: 24,
      }}>
        <span style={{ fontFamily: s.fonts.display, fontSize: Y.prixTaille, lineHeight: 1, letterSpacing: -2 }}>{prix(deal.salePrice)}</span>
        {deal.originalPrice > deal.salePrice && (
          <span style={{ fontFamily: s.fonts.body, fontSize: 38, color: s.inkSoft, textDecoration: "line-through" }}>
            {prix(deal.originalPrice)}
          </span>
        )}
      </div>

      {/* Lien (4:5 seulement : sur Facebook, la carte elle-même est le lien) */}
      {!carre && <div style={{
        position: "absolute", bottom: 52, left: 64, right: 64,
        display: "flex", justifyContent: "space-between", alignItems: "center",
        borderTop: `1px solid ${s.inkSoft}`, paddingTop: 22,
        fontFamily: s.fonts.body, fontSize: 24, letterSpacing: 2,
      }}>
        <span>🔗 <b>{adresse}</b></span>
        <span style={{ color: s.inkSoft }}>chez {deal.merchant.replace(/\s+(FR|EU|BE)$/i, "")}</span>
      </div>}

      {!carre && (
        <div style={{
          position: "absolute", right: 64, top: Y.suivant,
          fontFamily: s.fonts.body, fontSize: 20, letterSpacing: 6, color: s.inkSoft, textTransform: "uppercase",
        }}>Suivant →</div>
      )}
    </AbsoluteFill>
  );
};

export const Carrousel: React.FC<CarrouselProps> = (props) => (
  <StyleProvider styleId="zara">
    <Slide {...props} />
  </StyleProvider>
);
