/**
 * Story quotidienne (1er → 5 janvier) : un seul modèle, on change le compteur et la phrase.
 * Image fixe 1080 × 1920 (zones sûres des stories : rien d'important au-dessus de 250 ni sous 1680).
 * La zone du sticker lien (vers le formulaire d'alerte) reste libre ; `apercu` la dessine en pointillés pour la planche.
 */
import React from "react";
import { AbsoluteFill, staticFile } from "remotion";
import { Defs, Fond, Mannequin, Sacs, NOIR, ROUGE, OCRE, ENCRE, GOTHIC, SCRIPT, JOST } from "./SoldesVintage";
import { Ampoules, Rouleaux, MOT } from "./SoldesPresentation";

export type StoryProps = { jour: number; texte: string; accent?: string; apercu?: boolean };

export const STORIES: StoryProps[] = [
  { jour: 5, texte: "Les soldes", accent: "arrivent !" },
  { jour: 4, texte: "Vos boutiques préférées", accent: "réunies sur Goldeals Club." },
  { jour: 3, texte: "On déniche les meilleures", accent: "affaires pour vous." },
  { jour: 2, texte: "Vos marques. Votre taille.", accent: "Votre sélection personnalisée." },
  { jour: 1, texte: "Demain dès 8 h !", accent: "Pensez à activer votre alerte gratuite." },
];

export const StorySoldes: React.FC<StoryProps> = ({ jour, texte, accent, apercu = false }) => {
  const W = 720, X = (1080 - W) / 2;
  return (
    <AbsoluteFill>
      <Fond angle={9} />
      <svg width="1080" height="1920" style={{ position: "absolute", left: 0, top: 0, overflow: "visible" }}>
        <Defs />
        {/* l'enseigne lumineuse Goldeals Club */}
        {[X + 120, X + W - 120].map((x) => <line key={x} x1={x} y1={0} x2={x} y2={300} stroke={ENCRE} strokeWidth={4} strokeDasharray="9 5" />)}
        <rect x={X + 10} y={310} width={W} height={170} rx={20} fill={ENCRE} opacity={0.3} />
        <rect x={X} y={300} width={W} height={170} rx={20} fill={NOIR} stroke={OCRE} strokeWidth={6} />
        <rect x={X + 26} y={326} width={W - 52} height={118} rx={10} fill="#FBF6EA" />
        <image href={staticFile(MOT.src)} x={X + 60} y={385 - (W - 120) / MOT.ratio / 2} width={W - 120} height={(W - 120) / MOT.ratio} />
        <Ampoules x={X + 12} y={312} w={W - 24} h={146} pas={40} allume={1} r={6} />
        {/* le compteur mécanique : J − n */}
        <rect x={250 + 10} y={600 + 12} width={580} height={250} rx={18} fill={ENCRE} opacity={0.3} />
        <rect x={250} y={600} width={580} height={250} rx={18} fill={NOIR} stroke={OCRE} strokeWidth={6} />
        <text x={430} y={800} textAnchor="middle" fontFamily={GOTHIC} fontSize={210} fill="#FBF6EA">J −</text>
        <Rouleaux valeur={jour} x={590} y={622} debut={-200} taille={190} />
        <text x={540} y={570} textAnchor="middle" fontFamily={JOST} fontWeight={700} fontSize={30} letterSpacing="8" fill={NOIR}>LES SOLDES D’HIVER</text>
        <Mannequin x={-30} y={1290} s={0.5} entree={-60} sacs={false} tete={-4} />
        <Sacs x={830} y={1230} s={0.55} />
      </svg>
      {/* la date, en tampon rouge */}
      <div style={{ position: "absolute", left: 0, right: 0, top: 890, display: "flex", justifyContent: "center" }}>
        <div style={{ transform: "rotate(-2deg)", border: `5px solid ${ROUGE}`, borderRadius: 10, padding: "6px 26px 0", background: "rgba(251,246,234,.92)",
          fontFamily: GOTHIC, fontSize: 60, letterSpacing: "0.05em", color: ROUGE }}>{jour === 1 ? "DEMAIN · MERCREDI DÈS 8 H" : "MERCREDI 6 JANVIER · DÈS 8 H"}</div>
      </div>
      {/* la phrase du jour, écrite à la main */}
      <div style={{ position: "absolute", left: 70, right: 70, top: 1010, textAlign: "center", fontFamily: SCRIPT, lineHeight: 1.05 }}>
        <div style={{ fontSize: 92, color: NOIR }}>{texte}</div>
        {accent ? <div style={{ fontSize: accent.length > 26 ? 70 : 92, color: ROUGE, marginTop: 6 }}>{accent}</div> : null}
      </div>
      {/* emplacement du sticker lien (formulaire d'alerte) : laissé libre */}
      {apercu ? (
        <div style={{ position: "absolute", left: 300, width: 480, top: 1300, height: 150, border: `4px dashed ${ROUGE}`, borderRadius: 24, display: "flex", alignItems: "center", justifyContent: "center",
          fontFamily: JOST, fontWeight: 700, fontSize: 26, letterSpacing: "0.06em", color: ROUGE, textAlign: "center", background: "rgba(251,246,234,.5)" }}>STICKER LIEN<br />→ ALERTE GRATUITE</div>
      ) : null}
    </AbsoluteFill>
  );
};
