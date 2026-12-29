/**
 * Épisode 1, version « présentation » (brief du 29/12, choix A + A) : l'intro validée (boutique de nuit, calendrier,
 * compte à rebours), puis les boutiques partenaires (le mur), la signature « Vos boutiques préférées. Une seule adresse. »,
 * le fonctionnement, l'alerte, et la fin de l'épisode 1 inchangée dans son dernier état : la dernière image est
 * exactement celle du raccord avec l'épisode 2.
 * Le calage (voix, bruitages) vient de /home/claude/qa/presentation.py (presentation-timeline.json).
 */
import React from "react";
import { AbsoluteFill, Easing, Sequence, interpolate, useCurrentFrame } from "remotion";
import { Fond, k, amorti, NOIR, OCRE, ENCRE, SCRIPT, GOTHIC } from "./SoldesVintage";
import {
  Camera, Profondeur, Calendrier, CompteARebours, Devanture, Fondu, Iris, etatFinE1, T_RACCORD, V1, angleRayons, joursAvantSoldes,
  type EtatDevanture,
} from "./SoldesEpisodes";
import {
  GalerieEnseignes, SignatureCouronne, Parcours, AlerteEnveloppe, AngleDepart, angleDecor, KICKS_GALERIE,
  type TempsGalerie, type TempsSignature, type TempsParcours, type TempsAlerte, type OffreDemo, type ArticleAlerte,
} from "./SoldesPresentation";

/** Durées des plans (images, 30 i/s) : 33,8 s en tout. */
export const P1 = { nuit: 84, calendrier: 68, compte: 46, galerie: 141, signature: 159, parcours: 146, alerte: 224, fin: 147 };
const B = (() => {
  const ordre = ["nuit", "calendrier", "compte", "galerie", "signature", "parcours", "alerte", "fin"] as const;
  const b = {} as Record<(typeof ordre)[number], number>;
  let t = 0;
  for (const n of ordre) { b[n] = t; t += P1[n]; }
  return b;
})();
export const P1_FRAMES = B.fin + P1.fin;

// instants dans chaque scène (images depuis son début), calés sur la voix
const TG: TempsGalerie = { jd: 5, snipes: 38, puma: 63, autres: 70, compteur: 106 };
const TS: TempsSignature = { rassemble: 0, preferees: 9, adresse: 59, site: 104 };
const TP: TempsParcours = { deniche: 8, choisit: 43, clic: 69, marchand: 81, badges: 131 };
const TA: TempsAlerte = { arrivee: 0, ouvre: 18, marques: 37, taille: 77, mail: 116, appel: 148 };
/** les rayons de la signature reprennent exactement ceux de la fin du mur (la coupe ne se voit pas) */
const ANGLE_SIGNATURE = angleDecor(P1.galerie - 1, KICKS_GALERIE(TG)) + angleRayons(1);

/** Temps de la caméra : identique à l'épisode 1 pendant l'intro, puis il ralentit pour arriver au temps du raccord à la dernière image. */
const tempsP = (f: number) => (f <= B.galerie ? f : B.galerie + ((f - B.galerie) * (T_RACCORD - 1 - B.galerie)) / (P1_FRAMES - 1 - B.galerie));

/** Plan de fin (147 images) : mêmes états que la fin de l'épisode 1 (210 images), resserrés ; la dernière image = le raccord. */
const SONNE = 112; // la clochette, sur l'accord final
const tempsFin = (l: number) => interpolate(l, [0, 50, SONNE, P1.fin - 1], [0, 50, 158, 209], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
const etatFinP = (l: number, angle: number): EtatDevanture => {
  const e = etatFinE1(tempsFin(l), angle);
  const lb = 46 + ((l - 46) * (169 - 46)) / (P1.fin - 1 - 46); // balancement de la pancarte, à peine accéléré
  return {
    ...e,
    balance: l > 46 ? amorti((lb - 46) / 30, 4, 1.3, 0.5) : 0,
    tinte: l >= SONNE ? l - SONNE : -1, forceTinte: 0.45 * (1 - k(l, SONNE + 12, 22, Easing.inOut(Easing.sin))),
  };
};
const FinP: React.FC = () => {
  const l = useCurrentFrame();
  // l'horloge interne de la devanture (sac qui se balance) finit à la même image que la fin de l'épisode 1 (209) : raccord exact
  return <Sequence from={-(209 - (P1.fin - 1))} layout="none"><Devanture e={etatFinP(l, angleRayons(tempsP(B.fin + l), V1))} /></Sequence>;
};

/** « On déniche. Vous cliquez. » : une petite enseigne néon descend sous l'enseigne Goldeals Club, s'allume, s'éteint et remonte
 *  avant la dernière image (le raccord reste intact). */
const NEON = { descend: 46, allume: 55, eteint: 100, remonte: 106 };
const Neon: React.FC = () => {
  const l = useCurrentFrame();
  // l'enseigne bascule vers le bas sur sa charnière (sous l'enseigne Goldeals Club), puis se replie avant la fin
  const ouvre = k(l, NEON.descend, 10, Easing.out(Easing.back(1.6))) - k(l, NEON.remonte, 12, Easing.in(Easing.cubic));
  if (ouvre <= 0.001) return null;
  const hoquet = [[2, 3], [6, 7]].some(([a, b]) => l - NEON.allume >= a && l - NEON.allume <= b); // le néon hésite en s'allumant
  const on = l >= NEON.allume && l < NEON.eteint && !hoquet ? 1 - k(l, NEON.eteint - 4, 4) : 0;
  const Y = 470;
  const lueur = `0 0 6px rgba(255,214,170,${0.9 * on}), 0 0 18px rgba(232,72,72,${0.85 * on}), 0 0 40px rgba(232,72,72,${0.6 * on})`;
  return (
    <AbsoluteFill style={{ transform: `scaleY(${ouvre.toFixed(4)})`, transformOrigin: `540px ${Y}px` }}>
      <svg width="1080" height="1920" style={{ position: "absolute", left: 0, top: 0 }}>
        {[300, 780].map((x) => <g key={x}><circle cx={x} cy={Y - 4} r={6} fill={OCRE} stroke={ENCRE} strokeWidth={1.5} /><line x1={x} y1={Y - 4} x2={x} y2={Y + 6} stroke={ENCRE} strokeWidth={4} /></g>)}
        <rect x={150 + 8} y={Y + 14} width={780} height={120} rx={18} fill={ENCRE} opacity={0.35} />
        <rect x={150} y={Y + 4} width={780} height={120} rx={18} fill={NOIR} stroke={OCRE} strokeWidth={5} />
      </svg>
      <div style={{ position: "absolute", left: 150, width: 780, top: Y + 6, height: 116, display: "flex", alignItems: "center", justifyContent: "center",
        fontFamily: SCRIPT, fontSize: 82, color: on > 0 ? "#FFF1DC" : "#6b5a4a", textShadow: lueur }}>
        On déniche. Vous cliquez.
      </div>
    </AbsoluteFill>
  );
};

export type EpisodePresentationProps = {
  datePublication?: string; joursAvant?: number; veille?: "compteur" | "demain";
  nbBoutiques: number; boutiques?: string[]; offre: OffreDemo; produits: string[]; articles: ArticleAlerte[]; marques: string[];
};

export const EpisodePresentation: React.FC<EpisodePresentationProps> = ({ datePublication, joursAvant: joursDonnes = 5, veille = "compteur", nbBoutiques, boutiques, offre, produits, articles, marques }) => {
  const joursAvant = datePublication ? joursAvantSoldes(datePublication) : joursDonnes;
  const f = useCurrentFrame();
  const angle = angleRayons(tempsP(f), V1);
  // plan 1 : identique à l'épisode 1 (l'enseigne hésite, s'allume, la lumière tombe sur l'affiche)
  const l1 = f;
  const panne = [[4, 6], [9, 10], [13, 15]].some(([a, b]) => l1 >= a && l1 <= b) || l1 >= 18;
  const ouverture: EtatDevanture = {
    z: 1 + 0.03 * k(l1, 0, 100, Easing.inOut(Easing.sin)), rideau: 1, angle, courant: panne ? 1 : 0, cascade: k(l1, 18, 20, Easing.linear), or: k(l1, 21, 15),
    ecrit: k(l1, 36, 30, Easing.bezier(0.45, 0.05, 0.35, 1)), points: l1 >= 78 ? 3 : l1 >= 73 ? 2 : l1 >= 68 ? 1 : 0,
    pancarte: 0, face: 0, balance: 0, bandeau: 0, cloche: -1, nuit: 0.70, lumiere: panne ? k(l1, 18, 18) : 0,
  };
  return (
    <AbsoluteFill style={{ background: "#F3EAD6" }}>
      <Camera t={tempsP(f)}>
        <Fond angle={angle} />
        <Sequence from={0} durationInFrames={P1.nuit}><Devanture e={ouverture} /></Sequence>
        {/* le calendrier tourne 1,32 fois plus vite : le coup de tampon « 8 h » tombe sur « 8 heures » */}
        <Sequence from={B.calendrier} durationInFrames={P1.calendrier}><Calendrier joursAvant={joursAvant} duree={P1.calendrier} rythme={74 / 56} /></Sequence>
        <Sequence from={B.compte} durationInFrames={P1.compte}><CompteARebours joursAvant={joursAvant} duree={P1.compte} veille={veille} rythme={1.9} /></Sequence>
        <Sequence from={B.galerie} durationInFrames={P1.galerie}><GalerieEnseignes t={TG} nbBoutiques={nbBoutiques} boutiques={boutiques} /></Sequence>
        <Sequence from={B.signature} durationInFrames={P1.signature}>
          <AngleDepart.Provider value={ANGLE_SIGNATURE}><SignatureCouronne t={TS} boutiques={boutiques} /></AngleDepart.Provider>
        </Sequence>
        <Sequence from={B.parcours} durationInFrames={P1.parcours}><Parcours t={TP} offre={offre} produits={produits} /></Sequence>
        {/* l'alerte reste dans la vitrine pendant que la caméra recule jusqu'à la devanture */}
        <Sequence from={B.alerte} durationInFrames={P1.alerte + 40}>
          <Profondeur echelle={interpolate(f, [B.fin, B.fin + 24], [1, 0.9], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.inOut(Easing.cubic) })}>
            <AlerteEnveloppe t={TA} articles={articles} marques={marques} />
          </Profondeur>
        </Sequence>
        <Sequence from={B.fin} durationInFrames={P1.fin}><FinP /></Sequence>
        <Sequence from={B.fin} durationInFrames={P1.fin}><Neon /></Sequence>
        <Fondu B={B.calendrier} />
        <Iris B={B.compte} d={7} de={[340, 790]} vers={[540, 585]} />
        <Fondu B={B.galerie} d={6} />
        <Fondu B={B.parcours} d={6} />
        <Fondu B={B.alerte} d={6} />
      </Camera>
    </AbsoluteFill>
  );
};
