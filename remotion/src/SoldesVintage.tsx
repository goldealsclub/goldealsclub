/**
 * Vidéo des soldes Goldeals Club, direction « affiche imprimée 1955 » (validée par Goldy le 27/12).
 *
 * Quatre encres (rouge cerise, bordeaux, ocre, noir) sur papier crème vieilli : le papier est le blanc.
 * Bords d'encre irréguliers, léger décalage de repérage, ombres en trame de points, jamais de dégradé ni de halo.
 * Produits, logos et prix sont les vraies ressources : photos découpées aux ciseaux et collées.
 *
 * Mouvement : un geste principal à la fois, de vraies pauses. Les rayons tournent seuls, lentement et sans arrêt
 * (un rayon toutes les 8 s). Toutes les textures sont attachées à leur objet (rien ne scintille).
 * La boutique ouvre sur le store qui remonte ; entre deux scènes, le store redescend puis remonte.
 */
import React from "react";
import { AbsoluteFill, Easing, Img, Sequence, cancelRender, continueRender, delayRender, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import type { SoldesDeal, SoldesScene } from "./SoldesVoix";

if (typeof document !== "undefined" && typeof FontFace !== "undefined") {
  const polices: Array<[string, string, string, string]> = [
    ["Yellowtail", "yellowtail-latin-400-normal.woff2", "400", "normal"],
    ["League Gothic", "league-gothic-latin-400-normal.woff2", "400", "normal"],
    ["Ultra", "ultra-latin-400-normal.woff2", "400", "normal"],
    ["Jost", "jost-latin-500-normal.woff2", "500", "normal"],
    ["Jost", "jost-latin-600-normal.woff2", "600", "normal"],
    ["Jost", "jost-latin-700-normal.woff2", "700", "normal"],
    ["Playfair Display", "playfair-display-latin-500-italic.woff2", "500", "italic"],
  ];
  const handle = delayRender("polices de l'affiche");
  Promise.all(polices.map(([f, file, weight, style]) =>
    new FontFace(f, `url(${staticFile(`fonts/${file}`)}) format("woff2")`, { weight, style }).load().then((face) => document.fonts.add(face))))
    .then(() => continueRender(handle))
    .catch((err) => cancelRender(err));
}

// ── Encres ─────────────────────────────────────────────────────────
const PAPIER = "#E9DEC6", CARTON = "#F3EBD8", ROUGE = "#B3302A", BORDEAUX = "#6A2027", OCRE = "#C8963E", NOIR = "#1E1A16", ENCRE = "#26201B";
const GOTHIC = "League Gothic", SCRIPT = "Yellowtail", PRIX = "Ultra", JOST = "Jost", ITALIQUE = "Playfair Display";

export type SoldesVintageProps = {
  mode: "avant" | "pendant";
  deals: SoldesDeal[];
  hero: number;
  /** Offre de l'accroche, montrée dès les 2 premières secondes (absente des 5 offres qui suivent). */
  accroche?: SoldesDeal;
  /** Jours avant le lancement des soldes (vidéo « Les soldes arrivent ! »), calculé le jour de la fabrication. */
  joursAvant?: number;
  montage: Array<{ src: string; brand: string; categorie?: string; ratio?: number; remise?: number; verifie?: boolean }>;
  remiseMax?: number; // plus forte remise réelle du catalogue du jour
  nbBoutiques: number;
  nbOffres: number;
  scenes: SoldesScene[];
};
export const TRANSITION = 0; // les scènes ne se chevauchent plus : c'est le store qui fait la transition
export const soldesVintageFrames = (scenes: SoldesScene[]) => scenes.reduce((s, x) => s + x.frames, 0) || 300;

const TAU = Math.PI * 2;
const sortie = Easing.bezier(0.2, 0.9, 0.3, 1); // part vite, se pose en douceur
const pese = Easing.bezier(0.55, 0, 0.85, 0.4); // accélère comme un objet qui tombe
const k = (f: number, a: number, d: number, e = sortie) => interpolate(f, [a, a + d], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: e });
const fichier = (src: string) => (src.startsWith("data:") || src.startsWith("http") ? src : staticFile(src));
const amorti = (t: number, amp: number, periode: number, tau: number) => (t <= 0 ? 0 : amp * Math.exp(-t / tau) * Math.sin((TAU * t) / periode));
const euros = (v: number) => (Math.round(v * 100) % 100 === 0 ? `${Math.round(v)}` : v.toFixed(2).replace(".", ","));

// ── Filtres d'imprimerie ───────────────────────────────────────────
const Defs: React.FC = () => (
  <defs>
    <filter id="encre" x="-4%" y="-4%" width="108%" height="108%" colorInterpolationFilters="sRGB">
      <feTurbulence type="fractalNoise" baseFrequency="0.045" numOctaves={2} seed={11} result="n1" />
      <feDisplacementMap in="SourceGraphic" in2="n1" scale={3.6} xChannelSelector="R" yChannelSelector="G" result="d" />
      <feTurbulence type="fractalNoise" baseFrequency="0.55" numOctaves={3} seed={4} result="n2" />
      <feColorMatrix in="n2" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  -12 0 0 0 10.6" result="trous" />
      <feComposite in="d" in2="trous" operator="in" result="e" />
      <feTurbulence type="fractalNoise" baseFrequency="0.012" numOctaves={2} seed={21} result="n3" />
      <feColorMatrix in="n3" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0.55 0 0 0 0.74" result="charge" />
      <feComposite in="e" in2="charge" operator="in" />
    </filter>
    <filter id="trait" x="-4%" y="-4%" width="108%" height="108%">
      <feTurbulence type="fractalNoise" baseFrequency="0.06" numOctaves={2} seed={7} result="n" />
      <feDisplacementMap in="SourceGraphic" in2="n" scale={3.2} xChannelSelector="R" yChannelSelector="G" />
    </filter>
    <pattern id="papierfond" width="1080" height="1920" patternUnits="userSpaceOnUse"><image href={staticFile("campagne/papier.jpg")} width="1080" height="1920" /></pattern>
    <pattern id="trame" width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><circle cx="4.5" cy="4.5" r="2.1" fill={ENCRE} /></pattern>
    <pattern id="trame-fine" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><circle cx="3.5" cy="3.5" r="1.25" fill={ENCRE} /></pattern>
    <filter id="feutre" x="-10%" y="-10%" width="120%" height="120%">
      <feTurbulence type="fractalNoise" baseFrequency="0.09" numOctaves={2} seed={5} result="n" />
      <feDisplacementMap in="SourceGraphic" in2="n" scale={1.6} xChannelSelector="R" yChannelSelector="G" result="d" />
      <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves={2} seed={8} result="g" />
      <feColorMatrix in="g" type="matrix" values="0 0 0 0 0.35  0 0 0 0 0.22  0 0 0 0 0.08  0 0 0 0.7 -0.22" result="grain" />
      <feComposite in="grain" in2="d" operator="in" result="g2" />
      <feMerge><feMergeNode in="d" /><feMergeNode in="g2" /></feMerge>
    </filter>
    <filter id="chenille" x="-10%" y="-10%" width="120%" height="120%">
      <feTurbulence type="fractalNoise" baseFrequency="1.3" numOctaves={2} seed={9} result="n" />
      <feDisplacementMap in="SourceGraphic" in2="n" scale={1.4} xChannelSelector="R" yChannelSelector="G" result="d" />
      <feColorMatrix in="n" type="matrix" values="0 0 0 0 0.42  0 0 0 0 0.33  0 0 0 0 0.22  0 0 0 0.85 -0.28" result="grain" />
      <feComposite in="grain" in2="d" operator="in" result="g2" />
      <feMerge><feMergeNode in="d" /><feMergeNode in="g2" /></feMerge>
    </filter>
    <filter id="piqure" x="-30%" y="-30%" width="160%" height="160%">
      <feMorphology in="SourceAlpha" operator="dilate" radius={5.2} result="a5" />
      <feMorphology in="SourceAlpha" operator="dilate" radius={4.2} result="a4" />
      <feComposite in="a5" in2="a4" operator="out" result="anneau" />
      <feTurbulence type="fractalNoise" baseFrequency="0.55" numOctaves={1} seed={2} result="n" />
      <feColorMatrix in="n" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  9 0 0 0 -4.1" result="tirets" />
      <feComposite in="anneau" in2="tirets" operator="in" result="p" />
      <feFlood floodColor="#4a3112" /><feComposite in2="p" operator="in" />
    </filter>
    <pattern id="bouclette" width="3.4" height="3.4" patternUnits="userSpaceOnUse" patternTransform="rotate(20)">
      <circle cx="1.2" cy="1.3" r="1" fill="none" stroke="#c4b28a" strokeWidth={0.55} /><circle cx="2.9" cy="3" r="0.8" fill="none" stroke="#d2c29c" strokeWidth={0.5} />
    </pattern>
    <pattern id="feutrine" width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(-30)">
      <circle cx="1" cy="1.4" r="0.45" fill="#8f6526" /><circle cx="3.1" cy="3.2" r="0.35" fill="#e0b867" /><circle cx="2.6" cy="0.6" r="0.3" fill="#8f6526" />
    </pattern>
    <filter id="contact" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation={1.3} /></filter>
    <pattern id="satin" width="2.6" height="2.6" patternUnits="userSpaceOnUse" patternTransform="rotate(38)">
      <rect width="2.6" height="2.6" fill={OCRE} /><path d="M0 0 L0 2.6" stroke="#8a6322" strokeWidth={0.7} />
    </pattern>
    <pattern id="trame-ocre" width="10" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(75)"><circle cx="5" cy="5" r="2.6" fill={OCRE} /></pattern>
  </defs>
);

/** Découpe aux ciseaux : bord papier régulier, ombre nette qui se resserre quand le papier se pose.
 *  Les pixels presque transparents laissés par le détourage (reste du fond d'origine) sont supprimés. */
const FiltreDecoupe: React.FC<{ id: string; levee: number; portee?: number }> = ({ id, levee, portee = 1 }) => (
  <filter id={id} x="-12%" y="-12%" width="124%" height="124%" colorInterpolationFilters="sRGB">
    <feComponentTransfer in="SourceGraphic" result="net"><feFuncA type="linear" slope={1.7} intercept={-0.35} /></feComponentTransfer>
    <feMorphology in="net" operator="dilate" radius={9} result="d0" />
    <feGaussianBlur in="d0" stdDeviation={2.4} result="d1" />
    <feComponentTransfer in="d1" result="d2"><feFuncA type="linear" slope={5} intercept={-2} /></feComponentTransfer>
    <feTurbulence type="fractalNoise" baseFrequency="0.03" numOctaves={1} seed={3} result="n" />
    <feDisplacementMap in="d2" in2="n" scale={3} xChannelSelector="R" yChannelSelector="G" result="d" />
    <feFlood floodColor="#F4EDDC" /><feComposite in2="d" operator="in" result="bord" />
    <feOffset in="d" dx={(7 + 14 * levee) * portee} dy={(9 + 20 * levee) * portee} result="o" />
    <feFlood floodColor="#2a221a" floodOpacity={0.3 - 0.1 * levee} /><feComposite in2="o" operator="in" result="ombre" />
    <feMerge><feMergeNode in="ombre" /><feMergeNode in="bord" /><feMergeNode in="net" /></feMerge>
  </filter>
);

// ── Fond : papier fixe + rayons peints qui tournent seuls ─────────
const Fond: React.FC<{ angle?: number }> = ({ angle: impose }) => {
  const f = useCurrentFrame();
  const angle = impose ?? (f * (360 / 22)) / 240; // un rayon toutes les 8 s
  return (
    <AbsoluteFill>
      <Img src={staticFile("campagne/papier.jpg")} style={{ position: "absolute", inset: 0, width: 1080, height: 1920 }} />
      <Img src={staticFile("campagne/rayons.png")} style={{ position: "absolute", left: 250 - 1600, top: 1210 - 1600, width: 3200, height: 3200,
        transform: `rotate(${angle.toFixed(3)}deg)`, opacity: 0.62, mixBlendMode: "multiply" }} />
    </AbsoluteFill>
  );
};

// ── Le mannequin d'étalage (trois-quarts, tourné vers la gauche) ───
type Tenue = "varsity" | "doudoune" | "hoodie";
const TENUES: Record<Tenue, { corps: string; bande: string; manche: string; ombre: string }> = {
  varsity: { corps: BORDEAUX, bande: OCRE, manche: PAPIER, ombre: "url(#trame-ocre)" },
  doudoune: { corps: NOIR, bande: OCRE, manche: NOIR, ombre: "url(#trame)" },
  hoodie: { corps: ROUGE, bande: BORDEAUX, manche: ROUGE, ombre: "url(#trame)" },
};
const M = {
  tete: "M226 50 C258 52 274 88 270 126 C266 160 246 182 222 186 C204 188 190 180 182 168 C178 160 177 152 178 146 C172 142 170 136 172 130 C174 124 176 118 176 110 C176 84 192 50 226 50 Z",
  casquette: "M176 102 C174 60 206 32 244 34 C272 38 288 66 282 102 L278 110 C254 100 214 98 178 108 Z",
  visiere: "M180 104 C156 106 128 114 108 130 C128 138 162 132 192 118 Z",
  cou: "M210 176 C212 200 211 224 205 248 L252 248 C244 224 241 200 241 174 Z",
  buste: "M150 270 C176 250 210 244 228 246 C254 246 290 252 306 272 C318 300 318 340 308 380 C300 412 298 440 304 476 C310 512 312 548 306 586 C280 606 180 608 152 590 C144 552 146 514 152 478 C158 440 156 412 148 382 C138 342 138 300 150 270 Z",
  panLoin: "M206 250 C180 252 156 258 144 278 C134 332 132 432 138 560 L188 566 C192 470 196 384 202 300 Z",
  panPres: "M236 250 C270 252 302 262 314 282 C326 334 330 424 326 562 L254 570 C252 482 246 386 240 302 Z",
  manchePres: "M306 268 C326 276 338 300 342 336 C348 396 350 470 352 540 L322 546 C320 480 318 414 314 352 C312 318 310 292 306 268 Z",
  mancheLoin: "M150 276 C134 290 126 320 124 360 C120 420 118 480 118 530 L140 532 C140 470 142 410 146 360 Z",
  foulard: "M204 238 C222 250 240 252 256 240 L262 252 C244 268 216 268 198 252 Z",
  noeud: "M200 248 C188 256 176 270 170 292 L186 286 L184 304 C196 288 204 270 206 254 Z",
  pied: "M220 606 L232 606 L234 760 L218 760 Z",
  trepied: "M226 752 C212 770 186 800 146 826 L160 832 C196 810 214 790 226 772 Z M226 752 C240 770 266 800 306 824 L292 830 C258 810 240 790 226 772 Z M222 760 L230 760 L232 844 L220 844 Z",
};

/** Les deux sacs Goldeals (noir derrière, crème devant), dans le repère du mannequin. */
const dessinSacs = (f: number) => (
  <>
  {/* sacs Goldeals posés au pied du mannequin (décor) : de trois-quarts, soufflet, plis, cordelettes */}
  <ellipse cx="62" cy="846" rx="118" ry="12" fill="#2a221a" opacity={0.22} filter="url(#contact)" />
  <g transform="translate(-58 0)">
    {/* sac noir, derrière */}
    <g stroke={ENCRE} strokeWidth={2.4} strokeLinejoin="round" strokeLinecap="round">
      <path d="M112 712 L188 704 L200 840 L116 846 Z" fill={NOIR} filter="url(#encre)" />
      <path d="M188 704 L208 712 L214 836 L200 840 Z" fill="#000" filter="url(#encre)" />
      <path d="M112 712 L188 704 L208 712 L132 720 Z" fill="#2c2620" />
      <g transform={`rotate(${(1.6 * Math.sin((TAU * f) / 110 + 0.6)).toFixed(2)} 150 712)`}>
        <path d="M134 716 C134 676 170 672 172 712" fill="none" stroke={CARTON} strokeWidth={3.4} />
      </g>
      <circle cx="158" cy="780" r="24" fill="none" stroke={OCRE} strokeWidth={2.6} />
      <circle cx="158" cy="780" r="19" fill="none" stroke={OCRE} strokeWidth={1} strokeDasharray="2 2.4" />
      <text x="158" y="792" textAnchor="middle" fontFamily={PRIX} fontSize="30" fill={OCRE} stroke="none">G</text>
    </g>
    {/* sac crème, devant */}
    <g stroke={ENCRE} strokeWidth={2.4} strokeLinejoin="round" strokeLinecap="round">
      <path d="M20 726 L112 718 L120 846 L26 852 Z" fill={CARTON} filter="url(#trait)" />
      <path d="M112 718 L134 728 L138 838 L120 846 Z" fill="url(#trame-fine)" opacity={0.6} />
      <path d="M112 718 L134 728 L138 838 L120 846 Z" fill="none" filter="url(#trait)" />
      <path d="M20 726 L112 718 L134 728 L44 738 Z" fill="#E6D8BA" />
      <path d="M123 724 L126 842 M44 738 L40 744" strokeWidth={1.4} opacity={0.6} />
      <path d="M24 808 L117 802" stroke={ROUGE} strokeWidth={9} />
      <path d="M40 742 C42 770 40 790 38 800 M96 736 C98 760 97 780 96 796" strokeWidth={1.2} opacity={0.35} />
      <g transform={`rotate(${(1.8 * Math.sin((TAU * f) / 110)).toFixed(2)} 66 730)`}>
        <path d="M44 732 C44 688 90 684 92 726" fill="none" stroke={ROUGE} strokeWidth={3.4} />
        <circle cx="44" cy="734" r="3" fill={ROUGE} stroke="none" /><circle cx="92" cy="728" r="3" fill={ROUGE} stroke="none" />
      </g>
      <image href={staticFile("campagne/logo-mot.png")} x={26} y={753} width={88} height={10.4} preserveAspectRatio="xMidYMid meet" transform="rotate(-3 70 760)" />
      <path d="M38 776 L102 771" stroke={OCRE} strokeWidth={1.4} />
    </g>
  </g>
  </>
);
/** Les sacs seuls, posés où l'on veut (mêmes coordonnées que le mannequin qu'ils accompagnent d'habitude). */
const Sacs: React.FC<{ x: number; y: number; s: number }> = ({ x, y, s }) => {
  const f = useCurrentFrame();
  return <g transform={`translate(${x} ${y}) scale(${s})`}>{dessinSacs(f)}</g>;
};

/** Le mannequin glisse sur son trépied, freine, se balance par inertie puis ne bouge plus. */
const Mannequin: React.FC<{ x: number; y: number; s: number; entree: number; reactions?: number[]; tete?: number; sacs?: boolean; sauts?: number[]; penchees?: number[]; inclinaison?: number; hochements?: number[] }> = ({ x, y, s, entree, reactions = [], tete: teteBase = 0, sacs = true, sauts = [], penchees = [], inclinaison = 0, hochements = [] }) => {
  const tenue: Tenue = "varsity"; // même personnage dans toute la campagne
  const f = useCurrentFrame();
  const T = TENUES[tenue];
  const D = 22;
  const a = k(f, entree, D);
  const glisse = (1 - a) * 620;
  const t = (f - entree - D) / 30;
  // petite réaction (le mannequin « accuse le coup ») au moment où un prix tombe : amortie, à peine visible
  const reaction = reactions.reduce((v, r) => v + (f >= r ? amorti((f - r) / 30, 1.3, 0.55, 0.28) : 0), 0);
  // il se penche vers la fiche quand le tampon tombe, puis revient avec un peu d'inertie
  const penche = penchees.reduce((v, d) => { const u = (f - d) / 30; return v + (u > 0 && u < 1.1 ? -2.6 * Math.sin(Math.PI * Math.min(1, u / 1.1)) * (u < 0.35 ? u / 0.35 : 1) : 0); }, 0);
  const bascule = (f < entree + D ? 2.2 * (1 - a) * a * 4 * 0.5 : amorti(t, -3.2, 0.62, 0.32)) + reaction + penche + inclinaison;
  // petits hochements de tête sur les temps forts de la musique (épisode 2)
  const tete = teteBase + hochements.reduce((v, d) => v + (f >= d && f < d + 12 ? -1.8 * Math.exp(-(f - d) / 3.5) : 0), 0);
  const mp = `rotate(${(0.9 * Math.sin((TAU * f) / 140)).toFixed(3)} 310 270)`;
  const ml = `rotate(${(0.7 * Math.sin((TAU * f) / 140 + 1.3)).toFixed(3)} 148 278)`;
  const tt = tete ? `rotate(${tete.toFixed(3)} 226 182)` : undefined; // la tête pivote sur le cou
  // grosse remise : la casquette saute de surprise puis retombe (un petit rebond)
  const saut = sauts.reduce((v, d) => { const t = (f - d) / 13; return v + (t > 0 && t < 1 ? 30 * 4 * t * (1 - t) : t >= 1 && t < 1.45 ? 5 * Math.sin(Math.PI * (t - 1) / 0.45) : 0); }, 0);
  const retard = reactions.reduce((v, r) => v + (f >= r + 2 ? amorti((f - r - 2) / 30, 1.6, 0.5, 0.3) : 0), 0);
  const ct = saut || Math.abs(retard) > 0.02 ? `${tt ?? ""} translate(0 ${(-saut).toFixed(1)}) rotate(${(-saut * 0.3 - retard).toFixed(2)} 236 86)` : tt;
  return (
    <g transform={`translate(${(x + glisse).toFixed(1)} ${y}) scale(${s}) rotate(${bascule.toFixed(3)} 226 844)`}>
      <g fill="url(#papierfond)" stroke="url(#papierfond)" strokeWidth={6}>
        {[M.tete, M.cou, M.casquette, M.visiere, M.buste, M.panLoin, M.panPres, M.pied, M.trepied].map((d, i) => <path key={i} d={d} transform={i === 0 ? tt : i === 2 || i === 3 ? ct : undefined} />)}
        <path d={M.manchePres} transform={mp} /><path d={M.mancheLoin} transform={ml} />
      </g>
      <g transform="translate(3.5 2.5)" style={{ mixBlendMode: "multiply" }} filter="url(#encre)">
        <path d={M.casquette} fill={NOIR} transform={ct} /><path d={M.visiere} fill={NOIR} transform={ct} />
        <path d={M.foulard} fill={ROUGE} /><path d={M.noeud} fill={ROUGE} />
        <path d={M.mancheLoin} fill={T.manche} transform={ml} /><path d={M.panLoin} fill={T.corps} />
        <path d={M.manchePres} fill={T.manche} transform={mp} /><path d={M.panPres} fill={T.corps} />
        <path d="M140 540 L188 546 L188 566 L138 560 Z M254 552 L326 546 L326 562 L254 570 Z" fill={T.bande} />
        <path d="M320 528 L352 524 L352 540 L322 546 Z" fill={T.corps} transform={mp} /><path d="M118 516 L140 518 L140 532 L118 530 Z" fill={T.corps} transform={ml} />
        <path d={M.pied} fill={OCRE} /><path d={M.trepied} fill={NOIR} />
      </g>
      <g style={{ mixBlendMode: "multiply" }}>
        <path d="M238 106 C258 112 266 132 262 152 C258 170 244 182 224 186 C244 166 250 140 238 106 Z" fill="url(#trame-fine)" transform={tt} />
        <path d="M178 112 C176 124 176 134 182 140 C192 132 200 122 202 112 Z" fill="url(#trame-fine)" opacity={0.8} transform={tt} />
        <path d="M226 180 C228 204 228 226 222 248 L252 248 C244 224 241 200 241 176 Z" fill="url(#trame-fine)" />
        <path d="M206 300 C204 400 200 500 196 590 L240 596 C240 500 242 400 240 302 Z" fill="url(#trame-fine)" opacity={0.55} />
        <g transform={mp}><path d={M.manchePres} fill={T.ombre} opacity={0.7} transform="translate(10 0) scale(0.92 1) translate(-10 0)" /></g>
        <path d="M290 300 C300 360 304 440 304 560 L326 562 C330 424 326 334 314 282 Z" fill="url(#trame)" opacity={0.55} />
      </g>
      <g fill="none" stroke={ENCRE} strokeLinecap="round" strokeLinejoin="round" filter="url(#trait)">
        <g transform={tt}><path d={M.tete} strokeWidth={4.6} /></g>
        <g transform={ct}>
          <path d={M.casquette} strokeWidth={3.6} /><path d={M.visiere} strokeWidth={3.2} />
          <path d="M212 40 C222 56 226 76 226 98" strokeWidth={1.8} opacity={0.7} />
          <circle cx="244" cy="34" r="5" fill={OCRE} strokeWidth={2} />
        </g>
        <g transform={tt}>
          <path d="M240 122 C250 122 252 140 242 146" strokeWidth={2.2} />
          <path d="M186 124 C190 122 196 122 200 124" strokeWidth={1.6} opacity={0.55} />
        </g>
        <path d={M.cou} strokeWidth={3.4} />
        <path d={M.foulard} strokeWidth={2.6} /><path d={M.noeud} strokeWidth={2.6} />
        <path d={M.buste} strokeWidth={3} />
        <path d="M222 252 C218 360 214 470 212 600" strokeWidth={1.8} opacity={0.8} />
        <path d="M156 410 C190 420 250 420 300 404" strokeWidth={1.6} opacity={0.6} />
        <path d={M.mancheLoin} strokeWidth={3} transform={ml} /><path d={M.panLoin} strokeWidth={3.6} />
        <path d={M.manchePres} strokeWidth={3.4} transform={mp} /><path d={M.panPres} strokeWidth={5.2} />
        <path d="M264 320 C268 380 270 460 268 540 M178 330 C176 400 174 470 174 530" strokeWidth={1.6} opacity={0.75} />
        <path d="M320 528 L352 524" strokeWidth={2.2} transform={mp} /><path d="M118 516 L140 518" strokeWidth={2.2} transform={ml} />
        <path d="M152 590 C180 608 280 606 306 586" strokeWidth={3} />
        <path d={M.pied} strokeWidth={2.4} />
        <ellipse cx="226" cy="640" rx="16" ry="7" fill={OCRE} strokeWidth={2.4} />
        <ellipse cx="226" cy="732" rx="16" ry="7" fill={OCRE} strokeWidth={2.4} />
        <path d={M.trepied} strokeWidth={2.2} />
        <path d="M249 418 C250 440 248 462 245 486 M292 424 C295 450 294 476 291 500 M168 320 C164 370 164 420 168 470" strokeWidth={2.2} opacity={0.6} />
      </g>
      {sacs ? dessinSacs(f) : null}
      {/* écusson « G » en chenille, cousu sur le pan avant : il suit l'inclinaison du tissu */}
      <g transform="translate(283 366) rotate(3) skewY(-5) scale(0.9 1) translate(-283 -366)">
        <text x="283" y="388" textAnchor="middle" fontFamily={PRIX} fontSize="52" fill="#2a0b10" stroke="#2a0b10" strokeWidth={14} strokeLinejoin="round" opacity={0.5} filter="url(#contact)" transform="translate(1.6 2.4)">G</text>
        <text x="283" y="388" textAnchor="middle" fontFamily={PRIX} fontSize="52" fill={OCRE} stroke={OCRE} strokeWidth={13} strokeLinejoin="round">G</text>
        <text x="283" y="388" textAnchor="middle" fontFamily={PRIX} fontSize="52" fill="none" stroke="#5a3a12" strokeWidth={10.8} strokeLinejoin="round" strokeDasharray="2.6 2.2">G</text>
        <text x="283" y="388" textAnchor="middle" fontFamily={PRIX} fontSize="52" fill={OCRE} stroke={OCRE} strokeWidth={8.6} strokeLinejoin="round">G</text>
        <text x="283" y="388" textAnchor="middle" fontFamily={PRIX} fontSize="52" fill="url(#feutrine)" stroke="url(#feutrine)" strokeWidth={13} strokeLinejoin="round" opacity={0.55}>G</text>
        <text x="283" y="388" textAnchor="middle" fontFamily={PRIX} fontSize="52" fill="#EFE4CB">G</text>
        <text x="283" y="388" textAnchor="middle" fontFamily={PRIX} fontSize="52" fill="url(#bouclette)">G</text>
        <text x="283" y="388" textAnchor="middle" fontFamily={PRIX} fontSize="52" fill="none" stroke="#7d5f35" strokeWidth={1} strokeDasharray="2 1.8">G</text>
        <clipPath id="ecusson"><text x="283" y="388" textAnchor="middle" fontFamily={PRIX} fontSize="52">G</text></clipPath>
        <rect x="294" y="326" width="44" height="70" fill="url(#trame-fine)" opacity={0.32} clipPath="url(#ecusson)" />
      </g>
      {/* « G » brodé au fil d'or sur le devant de la casquette, qui suit la courbe du panneau */}
      <g transform={ct}><g transform="translate(214 74) rotate(-11) skewX(-7) scale(0.92 1) translate(-214 -74)">
        <text x="215" y="84" textAnchor="middle" fontFamily={PRIX} fontSize="21" fill="#0d0b09" opacity={0.6} transform="translate(0.8 1)">G</text>
        <text x="215" y="84" textAnchor="middle" fontFamily={PRIX} fontSize="21" fill="url(#satin)" stroke="#5e4214" strokeWidth={0.8}>G</text>
      </g></g>
    </g>
  );
};

/** Vraie photo produit, collée d'un geste : elle arrive un peu levée, se plaque sur le papier, l'ombre se resserre. */
const Colle: React.FC<{ id: string; src: string; x: number; y: number; w: number; h: number; rot: number; debut: number; posee?: boolean }> = ({ id, src, x, y, w, h, rot, debut, posee }) => {
  const f = useCurrentFrame();
  const a = k(f, debut, 11);
  if (a <= 0) return null;
  const levee = 1 - a;
  const cx = x + w / 2, cy = y + h / 2;
  return (
    <g opacity={Math.min(1, a * 4)} transform={`translate(${(-36 * levee).toFixed(1)} ${(-48 * levee).toFixed(1)}) rotate(${(rot - 4 * levee).toFixed(2)} ${cx} ${cy}) translate(${cx} ${cy}) scale(${(1 + 0.07 * levee).toFixed(4)}) translate(${-cx} ${-cy})`}>
      <FiltreDecoupe id={`decoupe-${id}`} levee={levee} portee={posee ? 0.3 : 1} />
      {posee ? <ellipse cx={cx} cy={y + h + 2} rx={w * 0.42} ry={7} fill="#2a221a" opacity={0.3 * a} filter="url(#contact)" /> : null}
      <image href={fichier(src)} x={x} y={y} width={w} height={h} preserveAspectRatio={posee ? "xMidYMax meet" : "xMidYMid meet"} filter={`url(#decoupe-${id})`} />
    </g>
  );
};

/**
 * Étiquette de prix nouée au dernier œillet du col (côté talon). La cordelette suit le col jusqu'au talon,
 * puis pend librement : une seule courbe continue, tendue par le poids de l'étiquette, avec son ombre.
 */
const EtiquetteAttachee: React.FC<{ deal: SoldesDeal; x: number; y: number; w: number; h: number; rot: number; texte: string; debut: number }> = ({ deal, x, y, w, h, rot, texte, debut }) => {
  const f = useCurrentFrame();
  const a = k(f, debut, 9);
  if (a <= 0) return null;
  const r = deal.ratio || h / w;
  const dw = r > h / w ? h / r : w, dh = r > h / w ? h : w * r;
  const ox = x + (w - dw) / 2, oy = y + (h - dh) / 2;
  const at = deal.attache || { x: 0.6, y: 0.04 };
  const d = deal.talon === "gauche" ? -1 : 1;
  const tw = 150, th = 74, fil = 30;
  const A = { x: ox + at.x * dw, y: oy + at.y * dh };
  const bord = d < 0 ? ox : ox + dw;
  const Q = { x: bord - d * (tw / 2 + 8), y: A.y + 58 }; // là où la cordelette quitte le col
  const t = (f - debut - 9) / 30;
  const angle = -rot + (f < debut + 9 ? d * 14 * (1 - a) : amorti(t, d * 9, 1.2, 0.8)) + 1.2 * Math.sin((TAU * f) / 78);
  const rad = (angle * Math.PI) / 180;
  const v = { x: -Math.sin(rad), y: Math.cos(rad) };
  const E = { x: Q.x + v.x * fil, y: Q.y + v.y * fil };
  const corde = `M${A.x.toFixed(1)} ${A.y.toFixed(1)} C${(A.x + (Q.x - A.x) * 0.45).toFixed(1)} ${(A.y + 26).toFixed(1)} ${(Q.x - v.x * 42).toFixed(1)} ${(Q.y - v.y * 42).toFixed(1)} ${Q.x.toFixed(1)} ${Q.y.toFixed(1)} `
    + `C${(Q.x + v.x * fil * 0.4 + d * 2).toFixed(1)} ${(Q.y + v.y * fil * 0.4).toFixed(1)} ${(E.x - v.x * fil * 0.3).toFixed(1)} ${(E.y - v.y * fil * 0.3).toFixed(1)} ${E.x.toFixed(1)} ${E.y.toFixed(1)}`;
  const forme = `M-${tw / 2} 16 L-${tw / 2 - 18} -4 L${tw / 2 - 18} -4 L${tw / 2} 16 L${tw / 2} ${th} L-${tw / 2} ${th} Z`;
  return (
    <g transform={`rotate(${rot} ${x + w / 2} ${y + h / 2})`} opacity={Math.min(1, a * 3)}>
      <path d={corde} fill="none" stroke="#2a221a" strokeOpacity={0.2} strokeWidth={3.2} transform="translate(3 5)" filter="url(#contact)" />
      <g transform={`translate(${E.x.toFixed(1)} ${(E.y - 8).toFixed(1)}) rotate(${angle.toFixed(2)})`}>
        <path d={forme} fill="#2a221a" opacity={0.18} transform="translate(5 7)" filter="url(#contact)" />
        <path d={forme} fill={CARTON} stroke={ENCRE} strokeWidth={2.4} filter="url(#trait)" />
        <circle cx="0" cy="8" r="7.5" fill="none" stroke={OCRE} strokeWidth={3} />
        <circle cx="0" cy="8" r="5.5" fill="#3a2f25" />
        <text x="0" y={th - 14} textAnchor="middle" fontFamily={PRIX} fontSize="40" fill={ROUGE} filter="url(#encre)">{texte}</text>
      </g>
      {/* cordelette torsadée : un trait sombre et un fil clair en pointillé */}
      <path d={corde} fill="none" stroke={ENCRE} strokeWidth={2.4} strokeLinecap="round" />
      <path d={corde} fill="none" stroke="#9c8a72" strokeWidth={0.9} strokeDasharray="1.6 2.2" strokeLinecap="round" />
      {/* nœud autour du lacet */}
      <ellipse cx={A.x} cy={A.y} rx="6.5" ry="4" fill="none" stroke={ENCRE} strokeWidth={2.2} />
      <path d={`M${A.x - 2} ${A.y + 3} l${-d * 5} 7 M${A.x + 2} ${A.y + 3} l${-d * 2} 8`} stroke={ENCRE} strokeWidth={1.8} strokeLinecap="round" />
    </g>
  );
};

const Surtitre: React.FC<{ x: number; y: number; texte: string; taille?: number; couleur?: string; opacite?: number; decale?: number; largeur?: number; align?: "left" | "center" | "right" }> = ({ x, y, texte, taille = 26, couleur = NOIR, opacite = 1, decale = 0, largeur, align = "left" }) => (
  <div style={{ position: "absolute", left: x, top: y + decale, width: largeur, textAlign: align, fontFamily: JOST, fontWeight: 600, fontSize: taille, letterSpacing: "0.32em",
    color: couleur, textTransform: "uppercase", opacity: opacite, mixBlendMode: "multiply" }}>{texte}</div>
);

/** Prix composé façon affiche promo : gros euros, puis « € » et centimes surélevés de la même taille (96€95),
 *  soulignés comme sur les étiquettes d'époque. Sans centimes : 40€. Aucune ambiguïté de lecture. */
const Prix: React.FC<{ valeur: number; taille: number; apparition: number }> = ({ valeur, taille, apparition }) => {
  const [entier, cents] = euros(valeur).split(",");
  const c = apparition;
  const exp = taille * 0.44;
  return (
    <div style={{ display: "flex", alignItems: "flex-start", color: NOIR, fontFamily: PRIX, lineHeight: 0.86, opacity: c > 0.02 ? Math.min(1, c * 4) : 0, transformOrigin: "0% 60%",
      transform: `scale(${(1 + 0.16 * (1 - c)).toFixed(4)})` }}>
      <span style={{ fontSize: taille, textShadow: `6px 5px 0 ${OCRE}`, display: "inline-flex" }}>
        {entier.split("").map((ch, i) => {
          // chaque chiffre se met en place l'un après l'autre, comme sur un afficheur de prix mécanique
          const l = Math.max(0, Math.min(1, c * 1.3 - i * 0.12));
          return <span key={i} style={{ display: "inline-block", transform: `translateY(${((1 - l) * -0.28 * taille).toFixed(1)}px)`, opacity: Math.min(1, l * 1.6) }}>{ch}</span>;
        })}
      </span>
      <span style={{ display: "flex", alignItems: "baseline", marginLeft: taille * 0.04, marginTop: taille * 0.05, fontSize: exp, lineHeight: 1,
        borderBottom: cents ? `${Math.max(4, Math.round(taille * 0.03))}px solid ${NOIR}` : "none", paddingBottom: cents ? taille * 0.03 : 0, textShadow: `3px 3px 0 ${OCRE}` }}>
        <span>€</span>{cents ? <span style={{ marginLeft: taille * 0.01 }}>{cents}</span> : null}
      </span>
    </div>
  );
};

/** Vrai logo Goldeals Club (mot-symbole du fichier officiel). */
const Logo: React.FC<{ x: number; y: number; largeur: number; opacite?: number }> = ({ x, y, largeur, opacite = 1 }) => {
  const r = largeur / 649;
  return (
    <div style={{ position: "absolute", left: x, top: y, width: largeur, height: 65 * r, overflow: "hidden", opacity: opacite }}>
      <Img src={staticFile("logo.png")} style={{ position: "absolute", width: 960 * r, height: 614 * r, left: -155 * r, top: -266 * r, mixBlendMode: "multiply" }} />
    </div>
  );
};

/** Poussée lente de caméra, avec un peu de profondeur entre les plans. */
const Plan: React.FC<{ duree: number; profondeur: number; children: React.ReactNode }> = ({ duree, profondeur, children }) => {
  const f = useCurrentFrame();
  const z = 1 + profondeur * interpolate(f, [0, duree], [0, 1], { extrapolateRight: "clamp", easing: Easing.inOut(Easing.sin) });
  return <AbsoluteFill style={{ transform: `scale(${z.toFixed(5)})`, transformOrigin: "50% 55%" }}>{children}</AbsoluteFill>;
};

// Zone de sécurité commune Reels / TikTok / Stories pour tout ce qui est important
// (textes, prix, logos, produits) : x 60 → 960, y 230 → 1500. Le décor peut en sortir.

/** Ruban d'affiche : sa largeur suit le texte (marges intérieures égales), il se déroule depuis la gauche. */
const Ruban: React.FC<{ x: number; y: number; texte: string; deroule: number; police?: string; poids?: number; taille?: number; hauteur?: number; espace?: string; marge?: number }> = ({
  x, y, texte, deroule, police = JOST, poids = 600, taille = 30, hauteur = 70, espace = "0.17em", marge = 42 }) => (
  <div style={{ position: "absolute", left: x - 34, top: y, padding: "0 34px 20px", transform: "rotate(-2deg)", transformOrigin: "0 50%",
    clipPath: `inset(-30px ${((1 - deroule) * 100).toFixed(2)}% 0 0)` }}>
    <div style={{ position: "relative", height: hauteur, padding: `0 ${marge}px`, display: "flex", alignItems: "center" }}>
      <svg width="40" height={hauteur + 16} viewBox="0 0 40 86" preserveAspectRatio="none" style={{ position: "absolute", left: -34, top: 14, overflow: "visible" }}>
        <path d="M0 0 L34 0 L34 70 L0 70 L16 35 Z" fill={BORDEAUX} filter="url(#encre)" style={{ mixBlendMode: "multiply" }} />
        <path d="M34 56 L34 70 L0 70" fill="none" stroke={ENCRE} strokeWidth={2} vectorEffect="non-scaling-stroke" />
      </svg>
      <svg width="40" height={hauteur + 16} viewBox="0 0 40 86" preserveAspectRatio="none" style={{ position: "absolute", right: -34, top: 14, overflow: "visible" }}>
        <path d="M6 0 L40 0 L24 35 L40 70 L6 70 Z" fill={BORDEAUX} filter="url(#encre)" style={{ mixBlendMode: "multiply" }} />
        <path d="M6 56 L6 70" fill="none" stroke={ENCRE} strokeWidth={2} vectorEffect="non-scaling-stroke" />
      </svg>
      <div style={{ position: "absolute", inset: 0, background: ROUGE, filter: "url(#encre)", mixBlendMode: "multiply" }} />
      <span style={{ position: "relative", fontFamily: police, fontWeight: poids, fontSize: taille, lineHeight: 1, letterSpacing: espace, marginRight: `-${espace}`,
        color: PAPIER, whiteSpace: "nowrap", paddingTop: 2 }}>{texte}</span>
    </div>
  </div>
);

/**
 * Invitation à aller sur le site, façon réclame : une ligne en petites capitales, l'adresse sur un ruban,
 * et une flèche tracée à la main qui pointe l'adresse puis la « tapote » de temps en temps.
 */
const Invitation: React.FC<{ x: number; y: number; ligne: string; debut: number; taille?: number; espace?: string }> = ({ x, y, ligne, debut, taille = 60, espace = "0.07em" }) => {
  const f = useCurrentFrame();
  const apparait = k(f, debut, 10);
  const deroule = k(f, debut + 4, 14);
  const trace = k(f, debut + 14, 12, Easing.inOut(Easing.quad));
  const t = f - debut - 34;
  const touche = t > 0 ? 6 * Math.pow(Math.max(0, Math.sin((TAU * t) / 54)), 3) : 0;
  return (
    <div style={{ position: "absolute", left: x, top: y, width: 760, height: 260 }}>
      <svg width="0" height="0" style={{ position: "absolute" }}><Defs /></svg>
      <div style={{ position: "absolute", left: 100, top: 0, fontFamily: JOST, fontWeight: 600, fontSize: 24, letterSpacing: "0.2em", textTransform: "uppercase", color: NOIR,
        opacity: apparait, transform: `translateY(${((1 - apparait) * 10).toFixed(1)}px)`, mixBlendMode: "multiply", whiteSpace: "nowrap" }}>{ligne}</div>
      <Ruban x={100} y={48} texte="GOLDEALSCLUB.COM" deroule={deroule} police={GOTHIC} poids={400} taille={taille} hauteur={Math.round(taille * 1.28)} espace={espace} marge={34} />
      <svg width="120" height="220" viewBox="0 0 120 220" style={{ position: "absolute", left: -2, top: 40, overflow: "visible",
        transform: `translate(${(touche * 0.9).toFixed(2)}px, ${(-touche * 0.45).toFixed(2)}px)` }}>
        <path d="M30 206 C10 160 14 110 44 84 C56 74 68 70 78 70" fill="none" stroke={ROUGE} strokeWidth={6.5} strokeLinecap="round"
          pathLength={1} strokeDasharray="1" strokeDashoffset={(1 - trace).toFixed(3)} filter="url(#trait)" style={{ mixBlendMode: "multiply" }} />
        {trace >= 1 ? <path d="M62 56 L80 70 L60 84" fill="none" stroke={ROUGE} strokeWidth={6.5} strokeLinecap="round" strokeLinejoin="round" filter="url(#trait)" style={{ mixBlendMode: "multiply" }} /> : null}
      </svg>
    </div>
  );
};

/** Même mannequin, même taille, même place dans toutes les scènes. */
const MANNEQUIN = { x: 690, y: 1080, s: 0.9 };

// ── Scène 1 : l'accroche ───────────────────────────────────────────
const Accroche: React.FC<{ mode: SoldesVintageProps["mode"]; deal: SoldesDeal; duree: number; joursAvant?: number; remiseMax?: number }> = ({ mode, deal, duree, joursAvant, remiseMax }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  // Accroche resserrée (27/12) : « Soldes » écrit en 0,7 s, le produit et son prix soldé visibles avant 2 s.
  const ecrit = k(f, 4, 20, Easing.bezier(0.45, 0.05, 0.35, 1));
  const trait = k(f, 22, 8);
  const chute = spring({ frame: f - 34, fps, config: { damping: 18, mass: 0.9, stiffness: 170 } });
  const ruban = k(f, 40, 12);
  const remise = `−${Math.round((1 - deal.salePrice / deal.originalPrice) * 100)} %`;
  const produit = { x: 70, y: 1090, w: 600, h: 300, rot: -5 };
  const prixVisible = k(f, 26, 8);
  const crayon = k(f, 30, 6, Easing.inOut(Easing.quad));
  const tombe = spring({ frame: f - 36, fps, config: { damping: 11, mass: 0.55, stiffness: 190 } });
  return (
    <AbsoluteFill>
      <Plan duree={duree} profondeur={0.012}>
        <svg width="0" height="0" style={{ position: "absolute" }}><Defs /></svg>
        {/* signature : le vrai logo Goldeals Club « présente », en haut dans la zone sûre */}
        <Logo x={96} y={238} largeur={330} opacite={k(f, 2, 8)} />
        <Surtitre x={446} y={242} texte="présente" taille={22} opacite={k(f, 4, 8)} />
        <div style={{ position: "absolute", left: 96, top: 292, width: 150, height: 3, background: NOIR, opacity: 0.85, transform: `scaleX(${k(f, 6, 10)})`, transformOrigin: "0 0" }} />
        <svg width="1080" height="1920" style={{ position: "absolute", inset: 0, overflow: "visible" }}>
          <defs>
            {/* l'écriture avance comme un pinceau : bord adouci et penché comme les lettres */}
            <linearGradient id="plume" x1="0" x2="1" y1="0" y2="0">
              <stop offset={Math.max(0, ecrit - 0.04)} stopColor="#fff" /><stop offset={Math.min(1, ecrit + 0.001)} stopColor="#000" />
            </linearGradient>
            <mask id="ecriture" maskUnits="userSpaceOnUse" x="-60" y="-380" width="1040" height="560">
              <rect x="-60" y="-380" width="1040" height="560" fill="url(#plume)" transform="skewX(-14)" />
            </mask>
            <clipPath id="trait-pinceau"><rect x="0" y="0" width={860 * trait} height="160" /></clipPath>
          </defs>
          <g transform="translate(70 612) rotate(-7)">
            <g mask="url(#ecriture)">
              <text x="10" y="9" fontFamily={SCRIPT} fontSize="330" fill={NOIR} filter="url(#encre)" style={{ mixBlendMode: "multiply" }}>Soldes</text>
              <text x="0" y="0" fontFamily={SCRIPT} fontSize="330" fill={ROUGE} filter="url(#encre)">Soldes</text>
            </g>
            <path d="M30 66 C260 119 560 109 820 26 C580 132 250 142 30 66 Z" fill={ROUGE} filter="url(#encre)" clipPath="url(#trait-pinceau)" style={{ mixBlendMode: "multiply" }} />
          </g>
          <g transform={`translate(0 ${((1 - chute) * -80).toFixed(1)})`} opacity={Math.min(1, chute * 3)}>
            <text x="950" y="937" textAnchor="end" fontFamily={GOTHIC} fontSize="236" letterSpacing="4" fill={OCRE} filter="url(#encre)" style={{ mixBlendMode: "multiply" }}>D'HIVER</text>
            <text x="943" y="930" textAnchor="end" fontFamily={GOTHIC} fontSize="236" letterSpacing="4" fill={NOIR} filter="url(#encre)" style={{ mixBlendMode: "multiply" }}>D'HIVER</text>
          </g>
        </svg>
        <Ruban x={96} y={1000} texte={mode === "pendant" ? (remiseMax ? `JUSQU'À −${remiseMax} % · DÈS MAINTENANT` : "DÈS MAINTENANT") : "MERCREDI 6 JANVIER · DÈS 8 H"} deroule={ruban} />
        {/* tampon au bout du ruban : l'attente (« J-5 ») avant les soldes, l'immédiateté (« C'est parti ») pendant */}
        {(() => {
          const t = k(f, 50, 5, Easing.out(Easing.cubic));
          if (t <= 0) return null;
          const centre = mode === "pendant" ? "GO" : joursAvant ? `J-${joursAvant}` : "BIENTÔT";
          return (
            <svg width="200" height="200" viewBox="-85 -85 170 170" style={{ position: "absolute", left: 168, top: 748, overflow: "visible", mixBlendMode: "multiply",
              opacity: 0.95 * Math.min(1, t * 2), transform: `rotate(${(10 - 6 * (1 - t)).toFixed(2)}deg) scale(${(1 + 0.4 * (1 - t) - 0.05 * Math.sin(Math.PI * k(f, 55, 4))).toFixed(4)})` }}>
              <defs><path id="ac-h" d="M-62 0 A62 62 0 0 1 62 0" /><path id="ac-b" d="M-70 0 A70 70 0 0 0 70 0" /></defs>
              <g filter="url(#encre)">
                <circle r="78" fill="rgba(243,235,216,.7)" stroke={ROUGE} strokeWidth={6} /><circle r="52" fill="none" stroke={ROUGE} strokeWidth={2.4} />
                <text textAnchor="middle" fontFamily={JOST} fontWeight={700} fontSize="15" letterSpacing="2.5" fill={ROUGE}><textPath href="#ac-h" startOffset="50%">{mode === "pendant" ? "C'EST PARTI" : "AVANT LES SOLDES"}</textPath></text>
                <text textAnchor="middle" fontFamily={JOST} fontWeight={700} fontSize="15" letterSpacing="2.5" fill={ROUGE}><textPath href="#ac-b" startOffset="50%">{mode === "pendant" ? "SOLDES OUVERTES" : "ACTIVEZ L'ALERTE"}</textPath></text>
                <text y="17" textAnchor="middle" fontFamily={GOTHIC} fontSize={centre.length > 4 ? 34 : 52} fill={ROUGE}>{centre}</text>
              </g>
            </svg>
          );
        })()}
        {/* le prix soldé de l'offre d'accroche, sous le produit : la promesse tenue dès les premières secondes */}
        <div style={{ position: "absolute", left: 96, top: 1404, display: "flex", alignItems: "center", gap: 26, opacity: prixVisible,
          transform: `translateY(${((1 - prixVisible) * 14).toFixed(1)}px)` }}>
          <Prix valeur={deal.salePrice} taille={124} apparition={tombe} />
          <div style={{ display: "flex", flexDirection: "column", gap: 6, fontFamily: JOST, color: NOIR }}>
            <span style={{ fontWeight: 700, fontSize: 24, letterSpacing: "0.14em", textTransform: "uppercase", color: ROUGE }}>★ Offre vedette</span>
            <span style={{ position: "relative", display: "inline-block", fontWeight: 500, fontSize: 42, lineHeight: 1, opacity: 0.78, whiteSpace: "nowrap" }}>
              {euros(deal.originalPrice)} €
              <svg viewBox="0 0 100 20" preserveAspectRatio="none" style={{ position: "absolute", left: "-5%", top: "22%", width: "110%", height: "56%", overflow: "visible" }}>
                <path d="M0 13 C30 10 65 8 100 5 M2 17 C35 14 68 12 98 9" pathLength={1} stroke={ROUGE} strokeWidth={5} vectorEffect="non-scaling-stroke" fill="none" strokeLinecap="round"
                  strokeDasharray="1" strokeDashoffset={(1 - crayon).toFixed(3)} style={{ mixBlendMode: "multiply" }} />
              </svg>
            </span>
            <span style={{ fontWeight: 700, fontSize: 24, letterSpacing: "0.14em", textTransform: "uppercase", color: BORDEAUX }}>chez {deal.merchant}</span>
            {/* avant le 6 janvier : un prix promo d'aujourd'hui, pas un prix soldé promis */}
            {mode === "avant" ? <span style={{ fontWeight: 600, fontSize: 21, letterSpacing: "0.12em", textTransform: "uppercase", opacity: 0.85 }}>promo du moment</span> : null}
          </div>
        </div>
      </Plan>
      <Plan duree={duree} profondeur={0.02}>
        <svg width="1080" height="1920" style={{ position: "absolute", inset: 0, overflow: "visible" }}>
          <Defs />
          <Mannequin {...MANNEQUIN} entree={26} reactions={[41]} />
          <Colle id="hero" src={deal.imageUrl} {...produit} debut={12} />
          <EtiquetteAttachee deal={deal} {...produit} texte={remise} debut={32} />
        </svg>
      </Plan>
    </AbsoluteFill>
  );
};

// ── Entrées variées du produit (épisode 2 : chaque offre arrive autrement) ──
export type EntreeProduit = "colle" | "portant" | "chute" | "bascule" | "zoom";
type Cadre = { x: number; y: number; w: number; h: number; rot: number };
const ProduitEntrant: React.FC<{ type: EntreeProduit; id: string; src: string; cadre: Cadre; debut: number }> = ({ type, id, src, cadre, debut }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  if (type === "colle") return <Colle id={id} src={src} {...cadre} debut={debut} />;
  const cx = cadre.x + cadre.w / 2, cy = cadre.y + cadre.h / 2;
  const pose = <Colle id={id} src={src} {...cadre} debut={-40} />;
  if (type === "portant") {
    // sur une tringle (sous la plaque de la boutique) : le produit glisse depuis la droite, freine, puis se balance sur son crochet
    const tringle = cadre.y + 28;
    const bas = { ...cadre, y: cadre.y + 50 };
    const pend = <Colle id={id} src={src} {...bas} debut={-40} />;
    const arrive = k(f, debut - 2, 14, Easing.out(Easing.cubic));
    const angle = f < debut + 12 ? -6 * arrive : amorti((f - debut - 12) / 30, -7, 1.1, 0.7) + 0.8 * Math.sin((TAU * f) / 96);
    return (
      <g>
        <g opacity={k(f, debut - 8, 6)} stroke={ENCRE} strokeLinecap="round" filter="url(#trait)">
          <path d={`M${cadre.x - 40} ${tringle} L${cadre.x + cadre.w + 40} ${tringle}`} strokeWidth={13} />
          <path d={`M${cadre.x - 40} ${tringle} L${cadre.x + cadre.w + 40} ${tringle}`} stroke={OCRE} strokeWidth={6} />
          <path d={`M${cadre.x - 30} ${tringle} L${cadre.x - 30} ${tringle - 60} M${cadre.x + cadre.w + 30} ${tringle} L${cadre.x + cadre.w + 30} ${tringle - 60}`} strokeWidth={6} />
        </g>
        <g transform={`translate(${((1 - arrive) * 1100).toFixed(1)} 0) rotate(${angle.toFixed(2)} ${cx} ${tringle})`}>
          <path d={`M${cx} ${tringle + 4} C${cx - 18} ${tringle + 4} ${cx - 18} ${tringle - 26} ${cx} ${tringle - 26} C${cx + 16} ${tringle - 26} ${cx + 14} ${tringle - 8} ${cx + 4} ${tringle - 4} L${cx} ${tringle + 30}`}
            fill="none" stroke={ENCRE} strokeWidth={5} strokeLinecap="round" filter="url(#trait)" />
          <path d={`M${cx} ${tringle + 30} L${cx} ${cy + 50 - cadre.h * 0.3}`} stroke={ENCRE} strokeWidth={2.4} strokeDasharray="1.6 2.2" />
          {pend}
        </g>
      </g>
    );
  }
  if (type === "chute") {
    // il tombe du haut du cadre au bout de sa ficelle et rebondit
    const r = spring({ frame: f - debut, fps, config: { damping: 9, mass: 0.7, stiffness: 150 } });
    const dy = (1 - r) * -1300;
    return (
      <g transform={`translate(0 ${dy.toFixed(1)})`} opacity={r > 0.01 ? 1 : 0}>
        <path d={`M${cx} ${-1400} L${cx} ${cadre.y + 30}`} stroke={ENCRE} strokeWidth={2.6} />
        <path d={`M${cx} ${-1400} L${cx} ${cadre.y + 30}`} stroke="#9c8a72" strokeWidth={1} strokeDasharray="1.6 2.2" />
        {pose}
      </g>
    );
  }
  if (type === "bascule") {
    // il se retourne comme un panneau d'affichage
    const r = spring({ frame: f - debut, fps, config: { damping: 12, mass: 0.6, stiffness: 140 } });
    // la photo n'est jamais étirée : le panneau tourne (largeur ≤ 1), puis le rebond est un léger balancement
    const sx = Math.max(0.02, Math.abs(Math.cos((1 - Math.min(1, r)) * Math.PI / 2)));
    const balance = r > 1 ? (r - 1) * 9 : 0;
    return <g opacity={r > 0.02 ? 1 : 0} transform={`rotate(${balance.toFixed(3)} ${cx} ${cadre.y + cadre.h}) translate(${cx} ${cy}) scale(${sx.toFixed(4)} 1) translate(${-cx} ${-cy})`}>{pose}</g>;
  }
  // zoom : il arrive de loin et s'écrase sur l'affiche, quelques traits marquent l'impact
  const r = spring({ frame: f - debut, fps, config: { damping: 14, mass: 0.6, stiffness: 210 } });
  const sc = 0.25 + 0.75 * r;
  const traits = k(f, debut + 6, 10);
  return (
    <g>
      <g opacity={Math.min(1, r * 3)} transform={`translate(${cx} ${cy}) scale(${sc.toFixed(4)}) rotate(${((1 - r) * -14).toFixed(2)}) translate(${-cx} ${-cy})`}>{pose}</g>
      {traits > 0 && traits < 1 ? [0, 1, 2, 3, 4, 5].map((i) => {
        const an = -2.6 + i * 0.42 + (i > 2 ? 2.2 : 0);
        const r0 = cadre.w * 0.46 + 30 * traits, r1 = r0 + 60 * (1 - traits);
        return <path key={i} d={`M${(cx + r0 * Math.cos(an)).toFixed(1)} ${(cy + r0 * 0.7 * Math.sin(an)).toFixed(1)} L${(cx + r1 * Math.cos(an)).toFixed(1)} ${(cy + r1 * 0.7 * Math.sin(an)).toFixed(1)}`}
          stroke={ENCRE} strokeWidth={6} strokeLinecap="round" opacity={1 - traits} filter="url(#trait)" />;
      }) : null}
    </g>
  );
};

// ── Scène 2 : une offre ────────────────────────────────────────────
type Pose = { x: number; y: number; s: number };
/** Geste du mannequin quand le prix tombe : varié d'une offre à l'autre (29/12 : rien de systématique).
 *  saut = la casquette saute ; penche = il se penche vers la fiche ; hoche = simple hochement, calme ;
 *  surprise = double regard vers le prix puis la casquette saute (la meilleure remise). */
export type Reaction = "saut" | "penche" | "hoche" | "surprise";
const Offre: React.FC<{ mode: SoldesVintageProps["mode"]; deal: SoldesDeal; index: number; total: number; prix: number; duree: number;
  entree?: EntreeProduit; pose?: Pose | null; sacs?: Pose; tete?: number; battements?: number[]; reaction?: Reaction; pub?: boolean }> = ({ mode, deal, index, total, prix, duree, entree = "colle", pose = MANNEQUIN, sacs, tete = -5, battements = [], reaction, pub }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  // Rythme resserré (27/12) : l'ancien prix reste seul à peine un demi-seconde ; prix soldé, tampon et « ding » ensemble.
  const plaque = spring({ frame: f - 4, fps, config: { damping: 15, mass: 0.8, stiffness: 150 } });
  const plaqueRot = -2 + (f > 16 ? amorti((f - 16) / 30, 2.6, 0.7, 0.35) : 0);
  const numero = k(f, 4, 6);
  const fiche = spring({ frame: f - 4, fps, config: { damping: 17, mass: 0.8, stiffness: 160 } });
  const crayon = k(f, Math.min(16, prix - 8), 7, Easing.inOut(Easing.quad));
  const tombe = spring({ frame: f - prix, fps, config: { damping: 11, mass: 0.55, stiffness: 190 } });
  const tampon = k(f, prix + 2, 4, Easing.out(Easing.cubic));
  const choc = k(f, prix + 6, 4); // écrasement du tampon à l'impact
  const secousse = f >= prix + 6 ? amorti((f - prix - 6) / 30, 2.2, 0.22, 0.12) : 0; // la fiche encaisse le coup
  const pourcent = Math.round((1 - deal.salePrice / deal.originalPrice) * 100);
  const jeu: Reaction = reaction ?? (pourcent >= 40 ? "saut" : "hoche");
  const nomProduit = deal.nom || deal.title.replace(new RegExp(`^${deal.brand.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s+`, "i"), "");
  // Vêtements (photo plus haute que large) : un peu plus grands et décalés vers la droite, face à la fiche.
  const ratio = deal.ratio ?? 0.5;
  // Photo très haute (vêtement porté) : colonne de droite, de la plaque jusqu'au-dessus du mannequin,
  // à côté de la fiche ; plus haute que large : un peu plus grande et décalée vers la droite ; sinon (chaussures) : en largeur.
  // version publicitaire : fiche et adresse remontées de 110 px, au-dessus des boutons et légendes des plateformes (bas de l'écran)
  const cadre = ratio >= 1.5 ? { x: 650, y: 418, w: 360, h: 650, rot: 3 }
    : ratio >= 0.9 ? (pub ? { x: 340, y: 408, w: 580, h: 430, rot: 4 } : { x: 330, y: 416, w: 600, h: 524, rot: 4 })
    : (pub ? { x: 80, y: 426, w: 860, h: 400, rot: 5 } : { x: 70, y: 436, w: 880, h: 470, rot: 5 });
  const FX = 64, FY = pub ? 834 : 944;
  const ficheT = `translate(${(FX - 90 * (1 - fiche)).toFixed(1)}px, ${(FY + 160 * (1 - fiche) + secousse).toFixed(1)}px) rotate(${(-3 - 5 * (1 - fiche)).toFixed(2)}deg)`;
  return (
    <AbsoluteFill>
      <Plan duree={duree} profondeur={0.012}>
        <svg width="1080" height="1920" style={{ position: "absolute", inset: 0, overflow: "visible" }}>
          <Defs />
          {/* plaque émaillée de l'enseigne : elle descend, se balance sur sa vis, puis se fixe */}
          <g transform={`translate(64 ${(236 - 400 * (1 - plaque)).toFixed(1)}) rotate(${plaqueRot.toFixed(3)} 310 0)`}>
            <rect x="8" y="10" width="620" height="176" rx="22" fill={ENCRE} opacity={0.25} />
            <rect width="620" height="176" rx="22" fill={NOIR} filter="url(#encre)" />
            <rect x="12" y="12" width="596" height="152" rx="14" fill="none" stroke={OCRE} strokeWidth={4} filter="url(#trait)" />
            <rect x="20" y="20" width="580" height="136" rx="10" fill="none" stroke={OCRE} strokeWidth={1.5} filter="url(#trait)" />
            {[[34, 34], [586, 34], [34, 142], [586, 142]].map(([cx, cy], i) => (
              <g key={i}><circle cx={cx} cy={cy} r="6" fill={OCRE} stroke={ENCRE} strokeWidth={1.5} /><path d={`M${cx - 4} ${cy} L${cx + 4} ${cy}`} stroke={ENCRE} strokeWidth={1.6} /></g>
            ))}
            <text x="58" y="118" fontFamily={SCRIPT} fontSize="96" fill={OCRE}>chez</text>
            <rect x="250" y="34" width="320" height="108" rx="10" fill="#F2EADA" filter="url(#trait)" />
            <image href={fichier(deal.merchantLogo)} x="270" y={88 - 46 * (deal.logoEchelle || 1)} width="280" height={92 * (deal.logoEchelle || 1)} preserveAspectRatio="xMidYMid meet" />
          </g>
          <g opacity={numero > 0 ? 1 : 0} transform={`translate(944 396) scale(${(1 + 0.12 * (1 - numero)).toFixed(4)}) translate(-944 -396)`}>
            <text x="944" y="396" textAnchor="end" fontFamily={GOTHIC} fontSize="150" fill={NOIR} filter="url(#encre)" style={{ mixBlendMode: "multiply" }}>
              {index + 1}<tspan fill={OCRE} fontSize="96" dx="4">/{total}</tspan>
            </text>
          </g>
        </svg>
        <Surtitre x={744} y={244} texte="Offre" taille={22} largeur={200} align="right" opacite={numero} />
        {/* fiche prix en carton : marges intérieures égales (44 px), hiérarchie ancien / nouveau prix */}
        <div style={{ position: "absolute", left: 0, top: 0, width: 600, height: 470, transformOrigin: "0 0", transform: ficheT, opacity: Math.min(1, fiche * 3) }}>
          <svg width="640" height="520" style={{ position: "absolute", left: 0, top: 0, overflow: "visible" }}>
            <Defs />
            <path d="M8 10 L608 10 L608 480 L8 480 Z" fill={ENCRE} opacity={0.22} />
            <path d="M0 0 L25 3 L50 -2.2 L75 4.6 L100 -0.6 L125 3.2 L150 -3 L175 3.8 L200 -1.4 L225 4.2 L250 -2.2 L275 3 L300 -3 L325 3.8 L350 -1.4 L375 4.2 L400 -0.6 L425 3 L450 -3 L475 3.8 L500 -1.4 L525 4.2 L550 -2.2 L575 3 L600 0 L600 470 L0 470 Z"
              fill={CARTON} stroke={ENCRE} strokeWidth={2.2} filter="url(#trait)" />
            <path d="M44 204 L556 204" stroke={ENCRE} strokeWidth={1.6} strokeDasharray="3 7" filter="url(#trait)" />
          </svg>
          <div style={{ position: "absolute", left: 44, top: 44, fontFamily: JOST, fontWeight: 700, fontSize: 28, lineHeight: 1, letterSpacing: "0.22em", color: ROUGE, textTransform: "uppercase", mixBlendMode: "multiply" }}>{deal.brand}</div>
          <div style={{ position: "absolute", left: 44, top: 88, width: 336, fontFamily: ITALIQUE, fontStyle: "italic", fontWeight: 500, fontSize: nomProduit.length > 20 ? 34 : 38, lineHeight: 1.12, color: NOIR }}>
            {/* retour à la ligne seulement entre deux mots (jamais au trait d'union : « B-Ambra ») */}
            {nomProduit.split(" ").map((m, i) => <React.Fragment key={i}>{i ? " " : ""}<span style={{ whiteSpace: "nowrap" }}>{m}</span></React.Fragment>)}
          </div>
          {/* ancien prix : la rature est dessinée sur toute sa largeur, au crayon rouge (absent si le prix de référence n'est pas fiable) */}
          {deal.sansAncien ? null : (
          <div style={{ position: "absolute", left: 44, top: 226, display: "inline-block", fontFamily: JOST, fontWeight: 500, fontSize: 44, lineHeight: 1, color: NOIR, opacity: 0.72, whiteSpace: "nowrap" }}>
            {euros(deal.originalPrice)} €
            <svg viewBox="0 0 100 20" preserveAspectRatio="none" style={{ position: "absolute", left: "-5%", top: "22%", width: "110%", height: "56%", overflow: "visible" }}>
              <path d="M0 13 C30 10 65 8 100 5 M2 17 C35 14 68 12 98 9" pathLength={1} stroke={ROUGE} strokeWidth={5} vectorEffect="non-scaling-stroke" fill="none" strokeLinecap="round"
                strokeDasharray="1" strokeDashoffset={(1 - crayon).toFixed(3)} style={{ mixBlendMode: "multiply" }} />
            </svg>
          </div>
          )}
          <div style={{ position: "absolute", left: 40, top: deal.sansAncien ? 250 : 292 }}><Prix valeur={deal.salePrice} taille={150} apparition={tombe} /></div>
          {/* coup de tampon « soldé », posé dans le carton (aucun bord ne le traverse) */}
          {tampon > 0 ? (
            <svg width="200" height="200" viewBox="-100 -100 200 200" style={{ position: "absolute", left: 386, top: pub && ratio < 0.9 ? 54 : 14, overflow: "visible", mixBlendMode: "multiply",
              opacity: (0.95 - 0.07 * choc) * Math.min(1, tampon * 2), transform: `rotate(${(-12 + 6 * (1 - tampon)).toFixed(2)}deg) scale(${(1 + 0.35 * (1 - tampon) - 0.06 * Math.sin(Math.PI * choc)).toFixed(4)})` }}>
              <defs>
                <path id="arc-haut" d="M-70 0 A70 70 0 0 1 70 0" />
                <path id="arc-bas" d="M-74 0 A74 74 0 0 0 74 0" />
              </defs>
              <g filter="url(#encre)">
                <circle r="86" fill="none" stroke={ROUGE} strokeWidth={6} /><circle r="58" fill="none" stroke={ROUGE} strokeWidth={2.4} />
                <text textAnchor="middle" fontFamily={JOST} fontWeight={700} fontSize="15" letterSpacing="3" fill={ROUGE}><textPath href="#arc-haut" startOffset="50%">{mode === "pendant" ? "SOLDES · GOLDEALS" : "PROMO · GOLDEALS"}</textPath></text>
                <text textAnchor="middle" fontFamily={JOST} fontWeight={700} fontSize="15" letterSpacing="3" fill={ROUGE}><textPath href="#arc-bas" startOffset="50%">{deal.prixVerifie ? "PRIX VÉRIFIÉ" : "OFFRE DU JOUR"}</textPath></text>
                <text y="12" textAnchor="middle" fontFamily={PRIX} fontSize="32" fill={ROUGE}>{deal.sansAncien ? "★" : `−${pourcent} %`}</text>
              </g>
            </svg>
          ) : null}
        </div>
        <Invitation x={40} y={pub ? 1306 : 1428} ligne="Découvrez l'offre sur" debut={18} />
      </Plan>
      <Plan duree={duree} profondeur={0.02}>
        <svg width="1080" height="1920" style={{ position: "absolute", inset: 0, overflow: "visible" }}>
          <Defs />
          <ProduitEntrant type={entree} id={`o${index}`} src={deal.imageUrl} cadre={cadre} debut={2} />
          {pose ? <Mannequin {...pose} entree={-60} reactions={jeu === "hoche" ? [] : jeu === "surprise" ? [prix + 2, prix + 13] : [prix + 2]} penchees={jeu === "penche" ? [prix + 6] : []} hochements={battements}
            tete={tete + (entree === "chute" ? -7 : entree === "portant" ? 5 : 2) * (1 - k(f, 2, 18)) + 3.5 * k(f, prix - 2, 6) - 3.5 * k(f, prix + 34, 12) - 4 * k(f, duree - 12, 8)
              + (jeu === "hoche" ? 2.6 * Math.sin(Math.PI * Math.min(1, Math.max(0, (f - prix - 3) / 14))) : 0)
              + (jeu === "surprise" ? -5 * k(f, prix + 6, 3) + 5 * k(f, prix + 11, 9, Easing.out(Easing.back(1.6))) : 0)}
            sacs={!sacs} sauts={jeu === "saut" ? [prix + 5] : jeu === "surprise" ? [prix + 12] : []} /> : null}
          {sacs ? <Sacs {...sacs} /> : null}
        </svg>
      </Plan>
    </AbsoluteFill>
  );
};

// ── Scène 3 : la vitrine (le montage) ──────────────────────────────
/** Compteur mécanique : chaque chiffre est un rouleau ; un rang ne bascule que pendant la retenue. */
const Compteur: React.FC<{ valeur: number; debut: number; duree: number }> = ({ valeur, debut, duree }) => {
  const f = useCurrentFrame();
  const v = valeur * interpolate(f, [debut, debut + duree], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.out(Easing.cubic) });
  const n = Math.round(valeur).toString().length;
  const H = 140;
  const cases: React.ReactNode[] = [];
  for (let i = 0; i < n; i++) {
    const rang = n - 1 - i;
    const base = Math.pow(10, rang);
    const pos = rang === 0 ? v % 10 : (Math.floor(v / base) % 10) + Math.max(0, Math.min(1, (v % base) - (base - 1)));
    if (i > 0 && rang % 3 === 2) cases.push(<div key={`e${i}`} style={{ width: 22 }} />);
    cases.push(
      <div key={i} style={{ width: 92, height: H, margin: "0 4px", background: NOIR, borderRadius: 8, overflow: "hidden", position: "relative", boxShadow: `5px 6px 0 ${OCRE}` }}>
        <div style={{ position: "absolute", left: 0, right: 0, top: 0, transform: `translateY(${(-pos * H).toFixed(1)}px)` }}>
          {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 0].map((d, j) => (
            <div key={j} style={{ height: H, display: "flex", alignItems: "center", justifyContent: "center", fontFamily: GOTHIC, fontSize: 128, lineHeight: 1, color: PAPIER }}>{d}</div>
          ))}
        </div>
        <div style={{ position: "absolute", left: 6, right: 6, top: H / 2 - 1, height: 2, background: PAPIER, opacity: 0.3 }} />
      </div>
    );
  }
  return <div style={{ display: "flex", justifyContent: "center" }}>{cases}</div>;
};

/** La promesse de la marque, imprimée en deux coups de tampon au-dessus de la vitrine (même lettrage que l'épisode 1). */
const Promesse: React.FC<{ debut: number }> = ({ debut }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const ligne = (t: number) => spring({ frame: f - t, fps, config: { damping: 12, mass: 0.6, stiffness: 210 } });
  const l1 = ligne(debut), l2 = ligne(debut + 9);
  const trait = k(f, debut + 16, 10, Easing.inOut(Easing.quad));
  const style = (v: number): React.CSSProperties => ({ opacity: Math.min(1, v * 3), transform: `scale(${(1.35 - 0.35 * v).toFixed(4)}) rotate(${((1 - v) * -3).toFixed(2)}deg)`, transformOrigin: "50% 60%" });
  return (
    <div style={{ position: "absolute", left: 0, right: 0, top: 262, textAlign: "center", fontFamily: GOTHIC, textTransform: "uppercase", letterSpacing: "0.03em", transform: "rotate(-1.5deg)" }}>
      <div style={{ ...style(l1), fontSize: 82, lineHeight: 1.02, color: NOIR }}>Vos boutiques préférées.</div>
      <div style={{ ...style(l2), fontSize: 118, lineHeight: 1.0, color: ROUGE, textShadow: `6px 5px 0 ${NOIR}`, marginTop: 6 }}>Une seule adresse.</div>
      <svg width="760" height="30" viewBox="0 0 760 30" style={{ display: "block", margin: "6px auto 0", overflow: "visible" }}>
        <path d="M10 18 C190 8 420 6 750 14" pathLength={1} stroke={OCRE} strokeWidth={9} strokeLinecap="round" fill="none" strokeDasharray="1" strokeDashoffset={(1 - trait).toFixed(3)} filter="url(#trait)" />
      </svg>
    </div>
  );
};

/** promesse (version publicitaire de l'épisode 2) : image où la promesse « Vos boutiques préférées. Une seule adresse. » prend la place du compteur ;
 *  sousTitre : la ligne sous « promos » (par défaut « dans N boutiques · actualisées chaque nuit »). */
const Vitrine: React.FC<{ mode: SoldesVintageProps["mode"]; items: SoldesVintageProps["montage"]; nbOffres: number; nbBoutiques: number; remiseMax?: number; duree: number; promesse?: number; sousTitre?: string; plusDe?: boolean }> = ({ mode, items, nbOffres, nbBoutiques, remiseMax, duree, promesse, sousTitre, plusDe }) => {
  const f = useCurrentFrame();
  // trois étagères dans la partie gauche de la vitrine (le mannequin se tient devant la partie droite)
  // dernière étiquette au-dessus du bord intérieur du cadre (y 1554)
  const rangs = [1044, 1280, 1508];
  const places: Array<[number, number, number]> = [[214, 0, 196], [430, 0, 196], [646, 0, 196], [214, 1, 196], [430, 1, 196], [646, 1, 196], [300, 2, 250], [560, 2, 250]];
  const vus = items.slice(0, places.length);
  // « jusqu'à −X % sur la sélection » = la plus forte remise des étiquettes visibles (jamais un chiffre qu'on ne voit pas)
  const remiseVue = Math.max(0, ...vus.map((it) => Math.round(it.remise ?? 0)));
  const remiseCarte = remiseVue || remiseMax;
  const promos = k(f, 10, 16, Easing.bezier(0.45, 0.05, 0.35, 1));
  const carte = k(f, 22, 10);
  const balance = amorti((f - 36) / 30, 7, 1.1, 0.8) + 0.8 * Math.sin((TAU * f) / 90);
  const sortie = promesse !== undefined ? k(f, promesse - 12, 10, Easing.inOut(Easing.quad)) : 0; // le compteur a disparu quand la promesse arrive
  return (
    <AbsoluteFill>
      <Plan duree={duree} profondeur={0.012}>
        <div style={{ position: "absolute", inset: 0, opacity: 1 - sortie, transform: `translateY(${(-26 * sortie).toFixed(1)}px)` }}>
          <Surtitre x={0} y={250} largeur={1080} align="center" texte={plusDe ? "Et ce n'est pas tout : plus de" : "Et ce n'est pas tout"} opacite={k(f, 6, 10)} />
          <div style={{ position: "absolute", left: 0, right: 0, top: 300 }}><Compteur valeur={nbOffres} debut={6} duree={30} /></div>
          <div style={{ position: "absolute", left: 0, right: 0, top: 452, textAlign: "center", fontFamily: SCRIPT, fontSize: 124, lineHeight: 1.1, color: ROUGE,
            textShadow: `6px 5px 0 ${NOIR}`, clipPath: `inset(-20% ${((1 - promos) * 100).toFixed(1)}% -20% 0)` }}>promos</div>
          <Surtitre x={0} y={604} largeur={1080} align="center" taille={24} texte={sousTitre ?? `dans ${nbBoutiques} boutiques · actualisées chaque nuit`} opacite={k(f, 24, 10)} />
        </div>
        {promesse !== undefined ? <Promesse debut={promesse} /> : null}
        <svg width="1080" height="1920" style={{ position: "absolute", inset: 0, overflow: "visible" }}>
          <Defs />
          {/* fond de vitrine : papier teinté, plus sombre en haut (profondeur), reflets peints sur la vitre */}
          <rect x="84" y="696" width="912" height="860" fill="url(#papierfond)" />
          <rect x="84" y="696" width="912" height="860" fill="#D6B37A" filter="url(#encre)" style={{ mixBlendMode: "multiply" }} opacity={0.66} />
          <rect x="84" y="696" width="912" height="120" fill="url(#trame)" opacity={0.22} />
          <path d="M770 700 L770 1552" stroke={NOIR} strokeWidth={10} filter="url(#trait)" />
          {/* lettres dorées sur la vitre : ombre noire décalée pour le contraste */}
          <g opacity={k(f, 4, 12)}>
            <text x="432" y="810" textAnchor="middle" fontFamily={SCRIPT} fontSize="96" fill={NOIR} transform="translate(4 4)" style={{ mixBlendMode: "multiply" }}>Goldeals Club</text>
            <text x="432" y="810" textAnchor="middle" fontFamily={SCRIPT} fontSize="96" fill="#D9A53F" stroke={ENCRE} strokeWidth={2.2} paintOrder="stroke" filter="url(#encre)">Goldeals Club</text>
          </g>
          <text x="432" y="852" textAnchor="middle" fontFamily={JOST} fontWeight={700} fontSize="22" letterSpacing="6" fill={BORDEAUX} style={{ mixBlendMode: "multiply" }} opacity={k(f, 8, 12)}>MODE · SNEAKERS · ACCESSOIRES</text>
          {rangs.map((y) => (
            <g key={y}>
              <path d={`M100 ${y - 14} L752 ${y - 14} L760 ${y} L92 ${y} Z`} fill="#E7C98A" stroke={ENCRE} strokeWidth={2} filter="url(#trait)" />
              <path d={`M92 ${y} L760 ${y} L760 ${y + 20} L92 ${y + 20} Z`} fill={OCRE} stroke={ENCRE} strokeWidth={2.6} filter="url(#trait)" />
              <path d={`M96 ${y + 20} L756 ${y + 20} L756 ${y + 34} L96 ${y + 34} Z`} fill="url(#trame)" opacity={0.5} />
            </g>
          ))}
          {vus.map((it, i) => {
            const [cx, r, w] = places[i];
            const h = 168;
            const y = rangs[r] - 14 - h;
            return (
              <g key={i}>
                <Colle id={`v${i}`} src={it.src} x={cx - w / 2} y={y} w={w} h={h} rot={0} debut={22 + i * 5} posee />
                {/* étiquette d'étagère : la marque et la vraie remise du produit (rien n'est posé sur la photo) */}
                <g opacity={k(f, 26 + i * 5, 8)} transform={`translate(${cx} ${rangs[r] + 1})`}>
                  <rect x={-w / 2 + 2} y="0" width={w - 4} height="44" fill={PAPIER} stroke={ENCRE} strokeWidth={2} />
                  <rect x={-w / 2 + 6} y="4" width={w - 12} height="36" fill="none" stroke={OCRE} strokeWidth={1.2} />
                  <text y="34" textAnchor="middle" fill={NOIR}>
                    <tspan fontFamily={GOTHIC} fontSize={Math.min(28, Math.max(17, (w - 104) / (0.47 * it.brand.length)))} letterSpacing="0.5">{it.brand.toUpperCase()}</tspan>
                    {it.remise ? <tspan fontFamily={GOTHIC} fontSize="38" fill={ROUGE} dx="8" opacity={k(f, 32 + i * 4, 6)}>−{it.remise} %</tspan> : null}
                  </text>
                </g>
              </g>
            );
          })}
          {/* carte suspendue dans la vitrine de droite : la plus forte remise réelle du jour */}
          {remiseCarte ? (
            <g opacity={carte} transform={`translate(851 700) rotate(${balance.toFixed(2)}) scale(0.88)`}>{/* hors de la colonne d'icônes de TikTok */}
              <path d="M0 0 L0 120" stroke={ENCRE} strokeWidth={2} />
              <g transform="translate(0 120)">
                <path d="M-88 10 L-70 -6 L70 -6 L88 10 L88 186 L-88 186 Z" fill="#2a221a" opacity={0.18} transform="translate(4 6)" filter="url(#contact)" />
                <path d="M-88 10 L-70 -6 L70 -6 L88 10 L88 186 L-88 186 Z" fill={CARTON} stroke={ENCRE} strokeWidth={2.4} filter="url(#trait)" />
                <circle cx="0" cy="6" r="6" fill="#3a2f25" stroke={OCRE} strokeWidth={2.4} />
                {/* avant le lancement : « Promos du moment » (pas encore des soldes), comme sur le site */}
                <text y="72" textAnchor="middle" fontFamily={SCRIPT} fontSize="54" fill={ROUGE} filter="url(#encre)">{mode === "pendant" ? "Soldes" : "Promos"}</text>
                <text y="104" textAnchor="middle" fontFamily={JOST} fontWeight={700} fontSize={mode === "pendant" ? 18 : 13} letterSpacing={mode === "pendant" ? 3 : 1.5} fill={NOIR}>{mode === "pendant" ? "JUSQU'À" : "DU MOMENT JUSQU'À"}</text>
                <text y="160" textAnchor="middle" fontFamily={PRIX} fontSize="50" fill={NOIR}>−{remiseCarte}<tspan fontSize="30"> %</tspan></text>
                <text y="180" textAnchor="middle" fontFamily={JOST} fontWeight={600} fontSize="12" letterSpacing="1.6" fill={BORDEAUX}>SUR LA SÉLECTION</text>
              </g>
            </g>
          ) : null}
          <rect x="70" y="682" width="940" height="888" fill="none" stroke={NOIR} strokeWidth={30} filter="url(#encre)" />
          <rect x="52" y="664" width="976" height="924" fill="none" stroke={ENCRE} strokeWidth={3} filter="url(#trait)" />
          <rect x="86" y="698" width="908" height="856" fill="none" stroke={ENCRE} strokeWidth={3} filter="url(#trait)" />
          <path d="M120 740 L300 740 L160 1120 L120 1120 Z M800 1180 L880 1180 L800 1400 L790 1400 Z" fill="#F6EFDF" opacity={0.38} filter="url(#trait)" />
        </svg>
      </Plan>
      <Plan duree={duree} profondeur={0.02}>
        <svg width="1080" height="1920" style={{ position: "absolute", inset: 0, overflow: "visible" }}>
          <Defs />
          <Mannequin {...MANNEQUIN} entree={-60} />
        </svg>
      </Plan>
    </AbsoluteFill>
  );
};

// ── Scène 4 : la fin, l'enseigne Goldeals Club ─────────────────────
/** Appel à l'action de la publicité : « Cliquez pour en profiter », souligné, et une flèche dessinée à la main vers le bouton des plateformes (en bas). */
const Cliquez: React.FC<{ debut: number }> = ({ debut }) => {
  const f = useCurrentFrame();
  const v = k(f, debut, 10);
  const trait = k(f, debut + 6, 10, Easing.inOut(Easing.quad));
  const fleche = k(f, debut + 12, 12, Easing.inOut(Easing.quad));
  const t = f - debut - 30;
  const rebond = t > 0 ? 7 * Math.pow(Math.max(0, Math.sin((TAU * t) / 48)), 3) : 0;
  return (
    <div style={{ position: "absolute", left: 100, top: 1322, width: 600, opacity: v, transform: `translateY(${((1 - v) * 10).toFixed(1)}px)` }}>
      <svg width="0" height="0" style={{ position: "absolute" }}><Defs /></svg>
      <div style={{ fontFamily: JOST, fontWeight: 700, fontSize: 40, letterSpacing: "0.1em", textTransform: "uppercase", color: NOIR, whiteSpace: "nowrap" }}>Cliquez pour en profiter</div>
      <svg width="600" height="24" viewBox="0 0 600 24" style={{ display: "block", overflow: "visible" }}>
        <path d="M2 12 C160 6 380 4 560 10" pathLength={1} stroke={ROUGE} strokeWidth={6} strokeLinecap="round" fill="none" strokeDasharray="1" strokeDashoffset={(1 - trait).toFixed(3)} filter="url(#trait)" style={{ mixBlendMode: "multiply" }} />
      </svg>
      {/* la flèche plonge vers le bouton de la publicité, sous l'image (au-dessus des légendes des réseaux) */}
      <svg width="140" height="170" viewBox="0 0 140 170" style={{ position: "absolute", left: 430, top: 58, overflow: "visible", transform: `translateY(${rebond.toFixed(2)}px)` }}>
        <path d="M18 8 C70 20 104 54 96 132" fill="none" stroke={ROUGE} strokeWidth={6.5} strokeLinecap="round" pathLength={1} strokeDasharray="1" strokeDashoffset={(1 - fleche).toFixed(3)} filter="url(#trait)" style={{ mixBlendMode: "multiply" }} />
        {fleche >= 1 ? <path d="M78 116 L96 138 L114 114" fill="none" stroke={ROUGE} strokeWidth={6.5} strokeLinecap="round" strokeLinejoin="round" filter="url(#trait)" style={{ mixBlendMode: "multiply" }} /> : null}
      </svg>
    </div>
  );
};

/** Réassurance de l'écran final (brief du 30/12, 16 h 12) : « ✓ Service gratuit · ✓ Sans surcoût », deux coches tracées au crayon rouge.
 *  Elle remplace « Cliquez pour en profiter » ; la flèche de l'adresse GOLDEALSCLUB.COM reste le seul guide vers l'action. */
const Reassurance: React.FC<{ debut: number }> = ({ debut }) => {
  const f = useCurrentFrame();
  const lignes = ["Service gratuit", "Sans surcoût"];
  return (
    <div style={{ position: "absolute", left: 104, top: 1316 }}>
      <svg width="0" height="0" style={{ position: "absolute" }}><Defs /></svg>
      {lignes.map((t, i) => {
        const v = k(f, debut + i * 7, 10);
        const coche = k(f, debut + i * 7 + 4, 9, Easing.inOut(Easing.quad));
        return (
          <div key={t} style={{ display: "flex", alignItems: "center", gap: 18, height: 58, opacity: v, transform: `translateY(${((1 - v) * 10).toFixed(1)}px)` }}>
            <svg width="46" height="46" viewBox="0 0 46 46" style={{ overflow: "visible", flex: "none" }}>
              <rect x="3" y="5" width="38" height="38" rx="5" fill="none" stroke={NOIR} strokeWidth={3} filter="url(#trait)" style={{ mixBlendMode: "multiply" }} />
              <path d="M9 24 L19 35 L42 4" pathLength={1} fill="none" stroke={ROUGE} strokeWidth={6.5} strokeLinecap="round" strokeLinejoin="round"
                strokeDasharray="1" strokeDashoffset={(1 - coche).toFixed(3)} filter="url(#trait)" style={{ mixBlendMode: "multiply" }} />
            </svg>
            <span style={{ fontFamily: JOST, fontWeight: 700, fontSize: 38, letterSpacing: "0.1em", textTransform: "uppercase", color: NOIR, whiteSpace: "nowrap" }}>{t}</span>
          </div>
        );
      })}
    </div>
  );
};

/** pub : version publicitaire (bouton des plateformes) — « Cliquez pour en profiter » et une flèche vers le bouton, sans « lien en bio ». */
const Fin: React.FC<{ mode: SoldesVintageProps["mode"]; duree: number; pub?: boolean }> = ({ mode, duree, pub }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const descente = spring({ frame: f - 4, fps, config: { damping: 13, mass: 1, stiffness: 120 } });
  const balance = f > 18 ? amorti((f - 18) / 30, 3.2, 1.0, 0.55) : -3 * (1 - descente);
  const or = k(f, 22, 14, Easing.inOut(Easing.cubic));
  const W = 840, H = 250, X = 120, Y = 250;
  const NB = 24;
  const ampoules = Array.from({ length: NB }, (_, i) => {
    const haut = i < NB / 2;
    const j = haut ? i : i - NB / 2;
    const bx = 36 + j * ((W - 72) / (NB / 2 - 1));
    const by = haut ? 0 : H;
    const ordre = haut ? j : NB - 1 - i + NB / 2; // le tour de l'enseigne
    const allumee = f >= 12 + ordre * 1.0 && (f < 44 || (Math.floor(f / 6) + j) % 4 !== 0);
    return (
      <g key={i}>
        <circle cx={bx} cy={by} r="11" fill={allumee ? "#F8EBC0" : "#6b5a40"} stroke={ENCRE} strokeWidth={2} />
        {allumee ? [0, 1, 2, 3, 4, 5, 6, 7].map((q) => {
          const an = (q * Math.PI) / 4 + 0.3;
          return <path key={q} d={`M${(bx + 16 * Math.cos(an)).toFixed(1)} ${(by + 16 * Math.sin(an)).toFixed(1)} L${(bx + 24 * Math.cos(an)).toFixed(1)} ${(by + 24 * Math.sin(an)).toFixed(1)}`}
            stroke={OCRE} strokeWidth={2.4} strokeLinecap="round" style={{ mixBlendMode: "multiply" }} />;
        }) : null}
      </g>
    );
  });
  const ecrit1 = k(f, 18, 16, Easing.bezier(0.45, 0.05, 0.35, 1));
  const ecrit2 = k(f, 30, 16, Easing.bezier(0.45, 0.05, 0.35, 1));
  const masque = (id: string, e: number) => (
    <>
      <linearGradient id={`p-${id}`} x1="0" x2="1" y1="0" y2="0">
        <stop offset={Math.max(0, e - 0.04)} stopColor="#fff" /><stop offset={Math.min(1, e + 0.001)} stopColor="#000" />
      </linearGradient>
      <mask id={id} maskUnits="userSpaceOnUse" x="-60" y="-260" width="1040" height="380">
        <rect x="-60" y="-260" width="1040" height="380" fill={`url(#p-${id})`} transform="skewX(-14)" />
      </mask>
    </>
  );
  return (
    <AbsoluteFill>
      <Plan duree={duree} profondeur={0.012}>
        <svg width="1080" height="1920" style={{ position: "absolute", inset: 0, overflow: "visible" }}>
          <Defs />
          <defs>{masque("deniche", ecrit1)}{masque("cliquez", ecrit2)}</defs>
          {/* l'enseigne descend au bout de ses chaînes, se balance, puis ses ampoules s'allument une à une */}
          <g transform={`translate(0 ${((1 - descente) * -420).toFixed(1)}) rotate(${balance.toFixed(3)} 540 ${Y - 60})`}>
            <path d={`M${X + 200} ${Y - 300} L${X + 200} ${Y} M${X + W - 200} ${Y - 300} L${X + W - 200} ${Y}`} stroke={ENCRE} strokeWidth={4} strokeDasharray="10 6" filter="url(#trait)" />
            <rect x={X + 8} y={Y + 10} width={W} height={H} rx="16" fill={ENCRE} opacity={0.25} />
            <rect x={X} y={Y} width={W} height={H} rx="16" fill={NOIR} filter="url(#encre)" />
            <rect x={X + 16} y={Y + 16} width={W - 32} height={H - 32} rx="10" fill="none" stroke={OCRE} strokeWidth={4} filter="url(#trait)" />
            <svg x={X + 80} y={Y + 70} width={W - 160} height={68} viewBox="155 266 649 65" preserveAspectRatio="xMidYMid meet">
              <defs><clipPath id="dorure"><rect x="155" y="250" width={(649 * or).toFixed(1)} height="100" /></clipPath></defs>
              <image href={staticFile("logo.png")} width={960} height={614} clipPath="url(#dorure)"
                style={{ filter: "invert(1) sepia(0.8) saturate(2.6) hue-rotate(2deg) brightness(0.95)", mixBlendMode: "screen" }} />
            </svg>
            <text x="540" y={Y + 186} textAnchor="middle" fontFamily={JOST} fontWeight={600} fontSize="24" letterSpacing="10" fill={OCRE} opacity={k(f, 34, 10)}>LES MEILLEURES PROMOS</text>
            <g transform={`translate(${X} ${Y})`}>{ampoules}</g>
          </g>
          <g transform="translate(64 770) rotate(-5)" mask="url(#deniche)">
            <text x="8" y="7" fontFamily={SCRIPT} fontSize="180" fill={NOIR} filter="url(#encre)" style={{ mixBlendMode: "multiply" }}>On déniche.</text>
            <text x="0" y="0" fontFamily={SCRIPT} fontSize="180" fill={ROUGE} filter="url(#encre)">On déniche.</text>
          </g>
          <g transform="translate(120 980) rotate(-5)" mask="url(#cliquez)">
            <text x="8" y="7" fontFamily={SCRIPT} fontSize="180" fill={OCRE} filter="url(#encre)" style={{ mixBlendMode: "multiply" }}>Vous cliquez.</text>
            <text x="0" y="0" fontFamily={SCRIPT} fontSize="180" fill={NOIR} filter="url(#encre)">Vous cliquez.</text>
          </g>
        </svg>
        {/* adresse un peu plus grande (lettres moins espacées : elle reste à gauche du mannequin) */}
        {/* appel à l'action : alerte (avant le 6 janvier) ou offres disponibles tout de suite (pendant) */}
        <div style={{ position: "absolute", left: 100, top: 1030, fontFamily: GOTHIC, fontSize: 66, lineHeight: 1.0, letterSpacing: "0.03em", color: NOIR, textTransform: "uppercase",
          opacity: k(f, 36, 8), transform: `translateY(${((1 - k(f, 36, 8)) * 12).toFixed(1)}px)`, mixBlendMode: "multiply" }}>
          {mode === "pendant" ? <>Découvrez les offres<br /><span style={{ color: ROUGE }}>maintenant</span></> : <>Activez votre alerte<br /><span style={{ color: ROUGE }}>soldes</span></>}
        </div>
        <Invitation x={0} y={1134} ligne="" debut={40} taille={78} espace="0.01em" />
        {/* « lien en bio » bien visible, dans la zone sûre des Reels et de TikTok */}
        {pub ? <Reassurance debut={50} /> : null}
        <div style={{ position: "absolute", left: 120, top: 1324, width: 560, opacity: k(f, 52, 10), transform: `translateY(${((1 - k(f, 52, 10)) * 10).toFixed(1)}px)`, display: pub ? "none" : undefined }}>
          <div style={{ display: "inline-flex", alignItems: "center", gap: 14, fontFamily: JOST, fontWeight: 700, fontSize: 40, letterSpacing: "0.14em", textTransform: "uppercase", color: NOIR,
            borderBottom: `5px solid ${ROUGE}`, paddingBottom: 6 }}>
            Lien en bio
            <svg width="34" height="34" viewBox="0 0 34 34" style={{ overflow: "visible" }}><path d="M17 30 L17 6 M6 16 L17 5 L28 16" fill="none" stroke={ROUGE} strokeWidth={5} strokeLinecap="round" strokeLinejoin="round" /></svg>
          </div>
          {mode === "avant" ? (
            <div style={{ marginTop: 16, fontFamily: JOST, fontWeight: 600, fontSize: 28, lineHeight: 1.35, letterSpacing: "0.1em", textTransform: "uppercase", color: BORDEAUX, mixBlendMode: "multiply" }}>
              Soldes d'hiver :<br />mercredi 6 janvier, 8 h
            </div>
          ) : null}
        </div>
      </Plan>
      <Plan duree={duree} profondeur={0.02}>
        <svg width="1080" height="1920" style={{ position: "absolute", inset: 0, overflow: "visible" }}>
          <Defs />
          <Mannequin {...MANNEQUIN} entree={-60} />
        </svg>
      </Plan>
    </AbsoluteFill>
  );
};

// ── Le store rayé de la vitrine (ouverture et transitions) ─────────
const Store: React.FC<{ bas: number; plaque?: boolean }> = ({ bas, plaque = true }) => {
  if (bas <= -70) return null;
  const n = 9, lg = 1080 / n;
  return (
    <svg width="1080" height="1920" style={{ position: "absolute", inset: 0 }}>
      <Defs />
      <g transform={`translate(0 ${(bas - 1920).toFixed(1)})`}>
        <rect x="0" y="-2000" width="1080" height="3920" fill="url(#papierfond)" />
        {Array.from({ length: n }, (_, i) => (i % 2 === 0 ? <rect key={i} x={i * lg} y="-2000" width={lg} height="3920" fill={ROUGE} filter="url(#encre)" style={{ mixBlendMode: "multiply" }} /> : null))}
        {Array.from({ length: n }, (_, i) => (
          <path key={`f${i}`} d={`M${i * lg} 1920 Q${(i + 0.5) * lg} 1976 ${(i + 1) * lg} 1920 Z`} fill={i % 2 === 0 ? ROUGE : "url(#papierfond)"} stroke={ENCRE} strokeWidth={2.6} filter="url(#trait)" />
        ))}
        <path d="M0 1920 L1080 1920" stroke={ENCRE} strokeWidth={3} filter="url(#trait)" />
        <rect x="0" y="1880" width="1080" height="40" fill="url(#trame)" opacity={0.35} />
        {plaque ? <g transform="translate(540 1180)">
          <rect x="-330" y="-70" width="660" height="140" fill={NOIR} filter="url(#encre)" />
          <rect x="-318" y="-58" width="636" height="116" fill="none" stroke={OCRE} strokeWidth={3} filter="url(#trait)" />
          <svg x={-270} y={-27} width={540} height={54} viewBox="155 266 649 65">
            <image href={staticFile("logo.png")} width={960} height={614} style={{ filter: "invert(1) sepia(0.7) saturate(2.2) hue-rotate(3deg) brightness(0.98)", mixBlendMode: "screen" }} />
          </svg>
        </g> : null}
      </g>
    </svg>
  );
};

/** Position du bas du store selon les limites de scène : il descend en accélérant, reste fermé un instant, puis remonte. */
type Limite = { B: number; court: boolean };
const basDuStore = (f: number, limites: Limite[]) => {
  let bas = -80;
  // ouverture de la boutique : le store remonte au début du film (plus vite : l'accroche se voit tout de suite)
  if (f < 10) bas = Math.max(bas, interpolate(f, [0, 10], [2000, -80], { easing: Easing.inOut(Easing.cubic), extrapolateRight: "clamp" }));
  for (const { B, court } of limites) {
    // entre deux offres : store plus rapide (6 + 2 + 8 images au lieu de 8 + 4 + 11), sans plaque
    const [d, p, m] = court ? [6, 1, 8] : [10, 2, 11];
    if (f >= B - d && f < B - p) bas = Math.max(bas, interpolate(f, [B - d, B - p], [-80, 2000], { easing: pese }));
    else if (f >= B - p && f < B + p) bas = 2000;
    else if (f >= B + p && f < B + p + m) bas = Math.max(bas, interpolate(f, [B + p, B + p + m], [2000, -80], { easing: Easing.inOut(Easing.cubic) }));
  }
  return bas;
};
const plaqueDuStore = (f: number, limites: Limite[]) => !limites.some(({ B, court }) => court && f >= B - 8 && f < B + 10);

export const SoldesVintage: React.FC<SoldesVintageProps> = ({ mode, deals, hero, accroche, joursAvant, montage, nbOffres, nbBoutiques, remiseMax, scenes }) => {
  const f = useCurrentFrame();
  const limites: Limite[] = [];
  let debut = 0;
  const sequences = scenes.map((s, n) => {
    const from = debut;
    debut += s.frames;
    if (n > 0) limites.push({ B: from, court: /^o\d+$/.test(s.id) && /^o\d+$/.test(scenes[n - 1].id) });
    let contenu: React.ReactNode = null;
    if (s.id === "accroche") contenu = <Accroche mode={mode} deal={accroche || deals[hero] || deals[0]} duree={s.frames} joursAvant={joursAvant} remiseMax={remiseMax} />;
    else if (/^o\d+$/.test(s.id)) {
      const i = Number(s.id.slice(1)) - 1;
      if (deals[i]) contenu = <Offre mode={mode} deal={deals[i]} index={i} total={deals.length} prix={s.prix ?? Math.round(s.frames * 0.45)} duree={s.frames} />;
    } else if (s.id === "montage") contenu = <Vitrine mode={mode} items={montage} nbOffres={nbOffres} nbBoutiques={nbBoutiques} remiseMax={remiseMax} duree={s.frames} />;
    else if (s.id === "fin") contenu = <Fin mode={mode} duree={s.frames} />;
    return <Sequence key={s.id} from={from} durationInFrames={s.frames}>{contenu}</Sequence>;
  });
  return (
    <AbsoluteFill style={{ background: PAPIER }}>
      <Fond />
      {sequences}
      <Store bas={basDuStore(f, limites)} plaque={plaqueDuStore(f, limites)} />
    </AbsoluteFill>
  );
};

/**
 * Bibliothèque de la campagne : chaque élément validé, rendu seul sur fond transparent, à partir du même code
 * que la vidéo (aucune illustration redessinée). Sert au site, aux visuels des réseaux et aux maquettes.
 */
export const CampagneElement: React.FC<{ element: "mannequin" }> = () => (
  <AbsoluteFill>
    <svg width="100%" height="100%" viewBox="-70 20 470 860" style={{ position: "absolute", inset: 0 }}>
      <Defs />
      <Mannequin x={0} y={0} s={1} entree={-60} />
    </svg>
  </AbsoluteFill>
);

// Éléments partagés avec les deux épisodes de la campagne (SoldesEpisodes.tsx)
export { ProduitEntrant, Defs, FiltreDecoupe, Fond, Mannequin, Sacs, Colle, EtiquetteAttachee, Surtitre, Prix, Logo, Plan, Ruban, Invitation, Compteur, Vitrine, Fin, Offre, Store, basDuStore,
  k, amorti, euros, fichier, sortie, pese, TAU, MANNEQUIN, PAPIER, CARTON, ROUGE, BORDEAUX, OCRE, NOIR, ENCRE, GOTHIC, SCRIPT, PRIX, JOST, ITALIQUE };
export type { Limite, Pose };
