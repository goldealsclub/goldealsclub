/**
 * Story « Nouveau réel » : publiée sur Facebook et Instagram juste après chaque réel,
 * pour envoyer les abonnés le regarder. Reprend la couverture du réel (même gabarit,
 * mêmes polices) dans une carte, sur fond noir, avec une invitation à aller sur le profil.
 *
 * Format 1080 × 1920. Le texte reste hors des bandes du haut et du bas, recouvertes par
 * l'interface des stories (nom du compte, barre de réponse).
 */
import React from "react";
import { AbsoluteFill } from "remotion";
import { Cover, type CoverProps } from "./Cover";

const IVORY = "#f8f5f1";
const INK = "#111111";
const SAND = "#e8e1d6";

// Partie de la couverture montrée dans la carte : la zone 3:4 (y 240 → 1680), celle des
// grilles de profil, qui contient tout l'essentiel.
const CROP_TOP = 240;
const CROP_H = 1440;
const CARD_W = 720;
const S = CARD_W / 1080;
const CARD_H = Math.round(CROP_H * S);
const CARD_TOP = 522;

export type StoryAnnonceProps = CoverProps;

export const StoryAnnonce: React.FC<StoryAnnonceProps> = (props) => {
  const theme = (props.themeLabel || "").toLocaleLowerCase("fr-FR");
  return (
    <AbsoluteFill style={{ background: INK, color: IVORY, fontFamily: "Sora" }}>
      <div style={{ position: "absolute", top: 262, left: 0, right: 0, textAlign: "center",
        fontWeight: 600, fontSize: 26, letterSpacing: 8, textTransform: "uppercase", color: SAND, opacity: 0.7 }}>
        Goldeals Club
      </div>
      <div style={{ position: "absolute", top: 318, left: 0, right: 0, textAlign: "center", whiteSpace: "nowrap",
        fontFamily: "Syne", fontWeight: 800, fontSize: 86, lineHeight: 1, letterSpacing: -3 }}>
        Nouveau réel
      </div>
      <div style={{ position: "absolute", top: 432, left: 60, right: 60, textAlign: "center",
        fontWeight: 400, fontSize: 36, lineHeight: 1.2, opacity: 0.85 }}>
        {theme === "pépite" ? "La pépite du jour est en ligne" : theme ? `La sélection ${theme} du jour est en ligne` : "La sélection du jour est en ligne"}
      </div>

      {/* Couverture du réel, en carte */}
      <div style={{ position: "absolute", left: (1080 - CARD_W) / 2, top: CARD_TOP, width: CARD_W, height: CARD_H,
        borderRadius: 40, overflow: "hidden", boxShadow: "0 30px 80px rgba(0,0,0,0.55)" }}>
        <div style={{ position: "absolute", left: 0, top: -CROP_TOP * S, width: 1080, height: 1920,
          transform: `scale(${S})`, transformOrigin: "top left" }}>
          <Cover {...props} />
        </div>
        {/* Bouton lecture : c'est une vidéo */}
        <div style={{ position: "absolute", left: CARD_W / 2 - 78, top: CARD_H / 2 - 78, width: 156, height: 156, borderRadius: "50%",
          background: "rgba(17,17,17,0.78)", display: "flex", alignItems: "center", justifyContent: "center" }}>
          <svg width="64" height="64" viewBox="0 0 24 24" style={{ marginLeft: 8 }}>
            <path d="M5 3l16 9-16 9z" fill={IVORY} />
          </svg>
        </div>
      </div>

      {/* Invitation */}
      <div style={{ position: "absolute", top: CARD_TOP + CARD_H + 44, left: 0, right: 0, display: "flex", justifyContent: "center" }}>
        <div style={{ background: IVORY, color: INK, borderRadius: 999, padding: "20px 44px", fontWeight: 600, fontSize: 40,
          display: "flex", alignItems: "center", gap: 18 }}>
          <svg width="34" height="34" viewBox="0 0 24 24">
            <path d="M12 3l8 8h-5v10h-6V11H4z" fill={INK} />
          </svg>
          Va le voir sur notre profil
        </div>
      </div>
    </AbsoluteFill>
  );
};
