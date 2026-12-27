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
  montage: Array<{ src: string; brand: string }>;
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
    <pattern id="trame-ocre" width="10" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(75)"><circle cx="5" cy="5" r="2.6" fill={OCRE} /></pattern>
  </defs>
);

/** Découpe aux ciseaux : bord papier irrégulier, ombre nette qui se resserre quand le papier se pose. */
const FiltreDecoupe: React.FC<{ id: string; levee: number }> = ({ id, levee }) => (
  <filter id={id} x="-12%" y="-12%" width="124%" height="124%" colorInterpolationFilters="sRGB">
    <feMorphology in="SourceAlpha" operator="dilate" radius={9} result="d0" />
    <feTurbulence type="fractalNoise" baseFrequency="0.035" numOctaves={1} seed={3} result="n" />
    <feDisplacementMap in="d0" in2="n" scale={7} xChannelSelector="R" yChannelSelector="G" result="d" />
    <feFlood floodColor="#F4EDDC" /><feComposite in2="d" operator="in" result="bord" />
    <feOffset in="d" dx={7 + 14 * levee} dy={9 + 20 * levee} result="o" />
    <feFlood floodColor="#2a221a" floodOpacity={0.3 - 0.1 * levee} /><feComposite in2="o" operator="in" result="ombre" />
    <feMerge><feMergeNode in="ombre" /><feMergeNode in="bord" /><feMergeNode in="SourceGraphic" /></feMerge>
  </filter>
);

// ── Fond : papier fixe + rayons peints qui tournent seuls ─────────
const Fond: React.FC = () => {
  const f = useCurrentFrame();
  const angle = (f * (360 / 22)) / 240; // un rayon toutes les 8 s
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
  pied: "M220 606 L232 606 L234 1000 L218 1000 Z",
  trepied: "M226 992 C212 1010 186 1040 146 1066 L160 1072 C196 1050 214 1030 226 1012 Z M226 992 C240 1010 266 1040 306 1064 L292 1070 C258 1050 240 1030 226 1012 Z M222 1000 L230 1000 L232 1084 L220 1084 Z",
};

/** Le mannequin glisse sur son trépied, freine, se balance par inertie puis ne bouge plus. */
const Mannequin: React.FC<{ x: number; y: number; s: number; tenue: Tenue; entree: number }> = ({ x, y, s, tenue, entree }) => {
  const f = useCurrentFrame();
  const T = TENUES[tenue];
  const D = 22;
  const a = k(f, entree, D);
  const glisse = (1 - a) * 620;
  const t = (f - entree - D) / 30;
  const bascule = f < entree + D ? 2.2 * (1 - a) * a * 4 * 0.5 : amorti(t, -3.2, 0.62, 0.32);
  return (
    <g transform={`translate(${(x + glisse).toFixed(1)} ${y}) scale(${s}) rotate(${bascule.toFixed(3)} 226 1084)`}>
      <g fill="url(#papierfond)" stroke="url(#papierfond)" strokeWidth={6}>
        {[M.tete, M.cou, M.casquette, M.visiere, M.buste, M.panLoin, M.panPres, M.manchePres, M.mancheLoin, M.pied, M.trepied].map((d, i) => <path key={i} d={d} />)}
      </g>
      <g transform="translate(3.5 2.5)" style={{ mixBlendMode: "multiply" }} filter="url(#encre)">
        <path d={M.casquette} fill={NOIR} /><path d={M.visiere} fill={NOIR} />
        <path d={M.foulard} fill={ROUGE} /><path d={M.noeud} fill={ROUGE} />
        <path d={M.mancheLoin} fill={T.manche} /><path d={M.panLoin} fill={T.corps} />
        <path d={M.manchePres} fill={T.manche} /><path d={M.panPres} fill={T.corps} />
        <path d="M140 540 L188 546 L188 566 L138 560 Z M254 552 L326 546 L326 562 L254 570 Z" fill={T.bande} />
        <path d="M320 528 L352 524 L352 540 L322 546 Z M118 516 L140 518 L140 532 L118 530 Z" fill={T.corps} />
        <path d={M.pied} fill={OCRE} /><path d={M.trepied} fill={NOIR} />
      </g>
      <g style={{ mixBlendMode: "multiply" }}>
        <path d="M238 106 C258 112 266 132 262 152 C258 170 244 182 224 186 C244 166 250 140 238 106 Z" fill="url(#trame-fine)" />
        <path d="M178 112 C176 124 176 134 182 140 C192 132 200 122 202 112 Z" fill="url(#trame-fine)" opacity={0.8} />
        <path d="M226 180 C228 204 228 226 222 248 L252 248 C244 224 241 200 241 176 Z" fill="url(#trame-fine)" />
        <path d="M206 300 C204 400 200 500 196 590 L240 596 C240 500 242 400 240 302 Z" fill="url(#trame-fine)" opacity={0.55} />
        <path d={M.manchePres} fill={T.ombre} opacity={0.7} transform="translate(10 0) scale(0.92 1) translate(-10 0)" />
        <path d="M290 300 C300 360 304 440 304 560 L326 562 C330 424 326 334 314 282 Z" fill="url(#trame)" opacity={0.55} />
      </g>
      <g fill="none" stroke={ENCRE} strokeLinecap="round" strokeLinejoin="round" filter="url(#trait)">
        <path d={M.tete} strokeWidth={4.6} /><path d={M.cou} strokeWidth={3.4} />
        <path d={M.casquette} strokeWidth={3.6} /><path d={M.visiere} strokeWidth={3.2} />
        <path d="M212 40 C222 56 226 76 226 98" strokeWidth={1.8} opacity={0.7} />
        <path d="M240 122 C250 122 252 140 242 146" strokeWidth={2.2} />
        <path d="M186 124 C190 122 196 122 200 124" strokeWidth={1.6} opacity={0.55} />
        <path d={M.foulard} strokeWidth={2.6} /><path d={M.noeud} strokeWidth={2.6} />
        <path d={M.buste} strokeWidth={3} />
        <path d="M222 252 C218 360 214 470 212 600" strokeWidth={1.8} opacity={0.8} />
        <path d="M156 410 C190 420 250 420 300 404" strokeWidth={1.6} opacity={0.6} />
        <path d={M.mancheLoin} strokeWidth={3} /><path d={M.panLoin} strokeWidth={3.6} />
        <path d={M.manchePres} strokeWidth={3.4} /><path d={M.panPres} strokeWidth={5.2} />
        <path d="M264 320 C268 380 270 460 268 540 M178 330 C176 400 174 470 174 530" strokeWidth={1.6} opacity={0.75} />
        <path d="M320 528 L352 524 M118 516 L140 518" strokeWidth={2.2} />
        <path d="M152 590 C180 608 280 606 306 586" strokeWidth={3} />
        <path d={M.pied} strokeWidth={2.4} />
        <ellipse cx="226" cy="640" rx="16" ry="7" fill={OCRE} strokeWidth={2.4} />
        <ellipse cx="226" cy="972" rx="16" ry="7" fill={OCRE} strokeWidth={2.4} />
        <path d={M.trepied} strokeWidth={2.2} />
        <circle cx="244" cy="34" r="5" fill={OCRE} strokeWidth={2} />
        <path d="M250 300 C254 340 252 380 246 420 M286 330 C292 380 294 430 290 480 M168 320 C164 370 164 420 168 470" strokeWidth={2.2} opacity={0.6} />
      </g>
      {tenue === "varsity" ? (
        <text x="262" y="378" fontFamily={PRIX} fontSize="62" fill={PAPIER} stroke={OCRE} strokeWidth={4} paintOrder="stroke" transform="rotate(4 280 360)">G</text>
      ) : null}
      {tenue === "doudoune" ? <path d="M238 258 L246 566" stroke={OCRE} strokeWidth={3} fill="none" filter="url(#trait)" /> : null}
      {tenue === "hoodie" ? (
        <text x="270" y="390" textAnchor="middle" fontFamily={SCRIPT} fontSize="40" fill={PAPIER} transform="rotate(-6 270 380)">Goldeals</text>
      ) : null}
      <text x="206" y="82" fontFamily={PRIX} fontSize="20" fill={OCRE} transform="rotate(-10 214 76)">G</text>
    </g>
  );
};

/** Vraie photo produit, collée d'un geste : elle arrive un peu levée, se plaque sur le papier, l'ombre se resserre. */
const Colle: React.FC<{ id: string; src: string; x: number; y: number; w: number; h: number; rot: number; debut: number }> = ({ id, src, x, y, w, h, rot, debut }) => {
  const f = useCurrentFrame();
  const a = k(f, debut, 11);
  if (a <= 0) return null;
  const levee = 1 - a;
  const cx = x + w / 2, cy = y + h / 2;
  return (
    <g opacity={Math.min(1, a * 4)} transform={`translate(${(-36 * levee).toFixed(1)} ${(-48 * levee).toFixed(1)}) rotate(${(rot - 4 * levee).toFixed(2)} ${cx} ${cy}) translate(${cx} ${cy}) scale(${(1 + 0.07 * levee).toFixed(4)}) translate(${-cx} ${-cy})`}>
      <FiltreDecoupe id={`decoupe-${id}`} levee={levee} />
      <image href={fichier(src)} x={x} y={y} width={w} height={h} preserveAspectRatio="xMidYMid meet" filter={`url(#decoupe-${id})`} />
    </g>
  );
};

/** Étiquette de prix en carton au bout de sa ficelle : elle descend, puis se balance et s'amortit. */
const Etiquette: React.FC<{ x: number; y: number; texte: string; debut: number; ficelle?: number; rot?: number }> = ({ x, y, texte, debut, ficelle = 170, rot = -9 }) => {
  const f = useCurrentFrame();
  const a = k(f, debut, 10);
  if (a <= 0) return null;
  const t = (f - debut - 10) / 30;
  const angle = rot + (f < debut + 10 ? 18 * (1 - a) : amorti(t, 14, 1.05, 0.7));
  const w = 190, h = 92;
  return (
    <g transform={`translate(${x} ${y - ficelle}) rotate(${angle.toFixed(2)}) translate(0 ${(ficelle * a).toFixed(1)})`}>
      <path d={`M0 ${-ficelle * a} C6 ${-ficelle * a * 0.6} -4 ${-ficelle * a * 0.3} 0 0`} fill="none" stroke={ENCRE} strokeWidth={2.4} filter="url(#trait)" />
      <path d={`M-${w / 2} 18 L-${w / 2 - 22} -4 L${w / 2 - 22} -4 L${w / 2} 18 L${w / 2} ${h} L-${w / 2} ${h} Z`} fill={CARTON} stroke={ENCRE} strokeWidth={2.6} filter="url(#trait)" />
      <circle cx="0" cy="12" r="7" fill={PAPIER} stroke={ENCRE} strokeWidth={2.2} />
      <text x="0" y={h - 16} textAnchor="middle" fontFamily={PRIX} fontSize="54" fill={ROUGE} filter="url(#encre)">{texte}</text>
    </g>
  );
};

const Surtitre: React.FC<{ x: number; y: number; texte: string; taille?: number; couleur?: string; opacite?: number; decale?: number; largeur?: number; align?: "left" | "center" | "right" }> = ({ x, y, texte, taille = 26, couleur = NOIR, opacite = 1, decale = 0, largeur, align = "left" }) => (
  <div style={{ position: "absolute", left: x, top: y + decale, width: largeur, textAlign: align, fontFamily: JOST, fontWeight: 600, fontSize: taille, letterSpacing: "0.32em",
    color: couleur, textTransform: "uppercase", opacity: opacite, mixBlendMode: "multiply" }}>{texte}</div>
);

/** Prix composé façon réclame 1955 : gros chiffres, centimes en exposant soulignés, € à part. */
const Prix: React.FC<{ valeur: number; taille: number; apparition: number }> = ({ valeur, taille, apparition }) => {
  const [entier, cents] = euros(valeur).split(",");
  const c = apparition;
  return (
    <div style={{ display: "flex", alignItems: "flex-start", color: NOIR, fontFamily: PRIX, lineHeight: 0.86, opacity: c > 0 ? 1 : 0, transformOrigin: "0% 60%",
      transform: `scale(${(1 + 0.14 * (1 - c)).toFixed(4)})` }}>
      <span style={{ fontSize: taille, textShadow: `6px 5px 0 ${OCRE}` }}>{entier}</span>
      <span style={{ display: "flex", flexDirection: "column", alignItems: "center", marginLeft: 8, marginTop: taille * 0.08 }}>
        {cents ? <span style={{ fontSize: taille * 0.42, borderBottom: `${Math.round(taille * 0.035)}px solid ${NOIR}`, paddingBottom: 4, textShadow: `4px 3px 0 ${OCRE}` }}>{cents}</span> : null}
        <span style={{ fontSize: taille * (cents ? 0.34 : 0.46), marginTop: cents ? 6 : 0, textShadow: `3px 3px 0 ${OCRE}` }}>€</span>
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

// ── Scène 1 : l'accroche ───────────────────────────────────────────
const Accroche: React.FC<{ mode: SoldesVintageProps["mode"]; deal: SoldesDeal; duree: number }> = ({ mode, deal, duree }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const ecrit = k(f, 12, 24, Easing.bezier(0.45, 0.05, 0.35, 1));
  const trait = k(f, 33, 10);
  const chute = spring({ frame: f - 38, fps, config: { damping: 18, mass: 0.9, stiffness: 170 } });
  const ruban = k(f, 46, 14);
  const remise = `−${Math.round(deal.discountPercent)} %`;
  return (
    <AbsoluteFill>
      <Plan duree={duree} profondeur={0.018}>
        <Surtitre x={96} y={150} texte="Goldeals Club présente" opacite={k(f, 10, 10)} decale={(1 - k(f, 10, 10)) * 14} />
        <div style={{ position: "absolute", left: 96, top: 196, width: 150, height: 3, background: NOIR, opacity: 0.85, transform: `scaleX(${k(f, 14, 12)})`, transformOrigin: "0 0" }} />
        <svg width="1080" height="1920" style={{ position: "absolute", inset: 0, overflow: "visible" }}>
          <Defs />
          <clipPath id="ecriture"><rect x="-40" y="-330" width={960 * ecrit} height="480" /></clipPath>
          <clipPath id="trait-pinceau"><rect x="0" y="0" width={860 * trait} height="160" /></clipPath>
          <g transform="translate(70 460) rotate(-7)">
            <g clipPath="url(#ecriture)">
              <text x="10" y="9" fontFamily={SCRIPT} fontSize="330" fill={NOIR} filter="url(#encre)" style={{ mixBlendMode: "multiply" }}>Soldes</text>
              <text x="0" y="0" fontFamily={SCRIPT} fontSize="330" fill={ROUGE} filter="url(#encre)">Soldes</text>
            </g>
            <path d="M30 66 C260 119 560 109 820 26 C580 132 250 142 30 66 Z" fill={ROUGE} filter="url(#encre)" clipPath="url(#trait-pinceau)" style={{ mixBlendMode: "multiply" }} />
          </g>
          <g transform={`translate(0 ${((1 - chute) * -80).toFixed(1)})`} opacity={Math.min(1, chute * 3)}>
            <text x="1010" y="800" textAnchor="end" fontFamily={GOTHIC} fontSize="236" letterSpacing="4" fill={OCRE} filter="url(#encre)" style={{ mixBlendMode: "multiply" }}>D'HIVER</text>
            <text x="1003" y="793" textAnchor="end" fontFamily={GOTHIC} fontSize="236" letterSpacing="4" fill={NOIR} filter="url(#encre)" style={{ mixBlendMode: "multiply" }}>D'HIVER</text>
          </g>
          <g transform="translate(96 846) rotate(-2)">
            <clipPath id="deroule"><rect x="-40" y="-10" width={(640 * ruban).toFixed(1)} height="110" /></clipPath>
            <g clipPath="url(#deroule)">
              <path d="M-34 14 L0 14 L0 84 L-34 84 L-18 49 Z" fill={BORDEAUX} filter="url(#encre)" style={{ mixBlendMode: "multiply" }} />
              <path d="M560 14 L594 14 L578 49 L594 84 L560 84 Z" fill={BORDEAUX} filter="url(#encre)" style={{ mixBlendMode: "multiply" }} />
              <rect x="0" y="0" width="560" height="70" fill={ROUGE} filter="url(#encre)" style={{ mixBlendMode: "multiply" }} />
              <path d="M0 70 L0 84 L-34 84 M560 70 L560 84" stroke={ENCRE} strokeWidth={2} fill="none" filter="url(#trait)" />
              <text x="280" y="46" textAnchor="middle" fontFamily={JOST} fontWeight={600} fontSize="30" letterSpacing="5" fill={PAPIER}>
                {mode === "pendant" ? "LES MEILLEURES AFFAIRES DU JOUR" : "MERCREDI 6 JANVIER · DÈS 8 H"}
              </text>
            </g>
          </g>
        </svg>
        <Logo x={96} y={1752} largeur={360} opacite={k(f, 70, 12)} />
        <Surtitre x={96} y={1808} texte="Les meilleures promos, vérifiées chaque nuit" taille={19} opacite={k(f, 74, 12)} />
      </Plan>
      <Plan duree={duree} profondeur={0.03}>
        <svg width="1080" height="1920" style={{ position: "absolute", inset: 0, overflow: "visible" }}>
          <Defs />
          <Colle id="hero" src={deal.imageUrl} x={30} y={1180} w={700} h={430} rot={-9} debut={54} />
          <Etiquette x={400} y={1262} texte={remise} debut={64} />
          <Mannequin x={560} y={790} s={1.12} tenue="varsity" entree={48} />
        </svg>
      </Plan>
    </AbsoluteFill>
  );
};

// ── Scène 2 : une offre ────────────────────────────────────────────
const Offre: React.FC<{ deal: SoldesDeal; index: number; total: number; prix: number; duree: number }> = ({ deal, index, total, prix, duree }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const plaque = spring({ frame: f - 8, fps, config: { damping: 15, mass: 0.8, stiffness: 150 } });
  const plaqueRot = -2 + (f > 20 ? amorti((f - 20) / 30, 2.6, 0.7, 0.35) : 0);
  const numero = k(f, 16, 6);
  const fiche = spring({ frame: f - 22, fps, config: { damping: 17, mass: 0.8, stiffness: 140 } });
  const crayon = k(f, prix - 8, 7, Easing.inOut(Easing.quad));
  const tombe = k(f, prix, 5);
  const tampon = k(f, prix + 4, 4, Easing.out(Easing.cubic));
  const remise = `−${Math.round(deal.discountPercent)} %`;
  const ficheT = `translate(${(64 - 90 * (1 - fiche)).toFixed(1)}px, ${(1150 + 160 * (1 - fiche)).toFixed(1)}px) rotate(${(-3 - 5 * (1 - fiche)).toFixed(2)}deg)`;
  const tenue = (["hoodie", "doudoune", "varsity"] as Tenue[])[index % 3];
  return (
    <AbsoluteFill>
      <Plan duree={duree} profondeur={0.018}>
        <svg width="1080" height="1920" style={{ position: "absolute", inset: 0, overflow: "visible" }}>
          <Defs />
          {/* plaque émaillée de l'enseigne : elle descend, se balance sur sa vis, puis se fixe */}
          <g transform={`translate(64 ${(150 - 330 * (1 - plaque)).toFixed(1)}) rotate(${plaqueRot.toFixed(3)} 310 0)`}>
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
          <g opacity={numero > 0 ? 1 : 0} transform={`translate(1010 290) scale(${(1 + 0.12 * (1 - numero)).toFixed(4)}) translate(-1010 -290)`}>
            <text x="1010" y="290" textAnchor="end" fontFamily={GOTHIC} fontSize="190" fill={NOIR} filter="url(#encre)" style={{ mixBlendMode: "multiply" }}>N°{index + 1}</text>
          </g>
        </svg>
        <Surtitre x={690} y={306} texte={`sur ${total} offres`} taille={22} largeur={320} align="right" opacite={numero} />
        {/* fiche prix en carton */}
        <div style={{ position: "absolute", left: 0, top: 0, width: 600, height: 470, transformOrigin: "0 0", transform: ficheT, opacity: Math.min(1, fiche * 3) }}>
          <svg width="640" height="520" style={{ position: "absolute", left: 0, top: 0, overflow: "visible" }}>
            <Defs />
            <path d="M8 10 L608 10 L608 480 L8 480 Z" fill={ENCRE} opacity={0.22} />
            <path d="M0 0 L25 3 L50 -2.2 L75 4.6 L100 -0.6 L125 3.2 L150 -3 L175 3.8 L200 -1.4 L225 4.2 L250 -2.2 L275 3 L300 -3 L325 3.8 L350 -1.4 L375 4.2 L400 -0.6 L425 3 L450 -3 L475 3.8 L500 -1.4 L525 4.2 L550 -2.2 L575 3 L600 0 L600 470 L0 470 Z"
              fill={CARTON} stroke={ENCRE} strokeWidth={2.2} filter="url(#trait)" />
            <path d="M44 178 L556 178" stroke={ENCRE} strokeWidth={1.6} strokeDasharray="3 7" filter="url(#trait)" />
          </svg>
          <div style={{ position: "absolute", left: 44, top: 200, fontFamily: JOST, fontWeight: 500, fontSize: 54, color: NOIR, opacity: 0.75 }}>{euros(deal.originalPrice)} €</div>
          {/* l'ancien prix barré au crayon rouge, juste avant que la voix dise le nouveau */}
          <svg width="640" height="520" style={{ position: "absolute", left: 0, top: 0, overflow: "visible" }}>
            <path d="M36 236 C90 226 150 222 214 214 M40 246 C100 236 160 232 220 226" stroke={ROUGE} strokeWidth={5} fill="none" strokeLinecap="round"
              strokeDasharray="420" strokeDashoffset={(420 * (1 - crayon)).toFixed(1)} style={{ mixBlendMode: "multiply" }} />
          </svg>
          <div style={{ position: "absolute", left: 44, top: 52, fontFamily: JOST, fontWeight: 700, fontSize: 26, letterSpacing: "0.27em", color: ROUGE, textTransform: "uppercase", mixBlendMode: "multiply" }}>{deal.brand}</div>
          <div style={{ position: "absolute", left: 44, top: 94, width: 520, fontFamily: ITALIQUE, fontStyle: "italic", fontWeight: 500, fontSize: 40, lineHeight: 1.08, color: NOIR,
            display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden", height: 88 }}>{deal.title}</div>
          <div style={{ position: "absolute", left: 40, top: 280 }}><Prix valeur={deal.salePrice} taille={170} apparition={tombe} /></div>
        </div>
      </Plan>
      <Plan duree={duree} profondeur={0.03}>
        <svg width="1080" height="1920" style={{ position: "absolute", inset: 0, overflow: "visible" }}>
          <Defs />
          <Colle id={`o${index}`} src={deal.imageUrl} x={70} y={450} w={900} h={460} rot={7} debut={12} />
          {/* coup de tampon « soldé » au moment où la voix dit le prix */}
          {tampon > 0 ? (
            <g transform={`translate(650 1118) rotate(${(-14 + 6 * (1 - tampon)).toFixed(2)}) scale(${(1 + 0.35 * (1 - tampon)).toFixed(4)})`} opacity={0.95 * Math.min(1, tampon * 2)}
              style={{ mixBlendMode: "multiply" }} filter="url(#encre)">
              <circle r="92" fill="none" stroke={ROUGE} strokeWidth={7} /><circle r="79" fill="none" stroke={ROUGE} strokeWidth={2.5} />
              <text y="16" textAnchor="middle" fontFamily={PRIX} fontSize="40" fill={ROUGE}>{remise}</text>
              <text y="-38" textAnchor="middle" fontFamily={JOST} fontWeight={700} fontSize="15" letterSpacing="4" fill={ROUGE}>SOLDÉ</text>
              <text y="57" textAnchor="middle" fontFamily={JOST} fontWeight={700} fontSize="13" letterSpacing="3" fill={ROUGE}>PRIX VÉRIFIÉ</text>
            </g>
          ) : null}
          <Mannequin x={700} y={1020} s={1.22} tenue={tenue} entree={18} />
        </svg>
      </Plan>
    </AbsoluteFill>
  );
};

// ── Le store rayé de la vitrine (ouverture et transitions) ─────────
const Store: React.FC<{ bas: number }> = ({ bas }) => {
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
        <g transform="translate(540 1500)">
          <rect x="-330" y="-70" width="660" height="140" fill={NOIR} filter="url(#encre)" />
          <rect x="-318" y="-58" width="636" height="116" fill="none" stroke={OCRE} strokeWidth={3} filter="url(#trait)" />
          <svg x={-270} y={-27} width={540} height={54} viewBox="155 266 649 65">
            <image href={staticFile("logo.png")} width={960} height={614} style={{ filter: "invert(1) sepia(0.7) saturate(2.2) hue-rotate(3deg) brightness(0.98)", mixBlendMode: "screen" }} />
          </svg>
        </g>
      </g>
    </svg>
  );
};

/** Position du bas du store selon les limites de scène : il descend en accélérant, reste fermé un instant, puis remonte. */
const basDuStore = (f: number, limites: number[]) => {
  let bas = -80;
  // ouverture de la boutique : le store remonte au début du film
  if (f < 16) bas = Math.max(bas, interpolate(f, [0, 16], [2000, -80], { easing: Easing.inOut(Easing.cubic), extrapolateRight: "clamp" }));
  for (const B of limites) {
    if (f >= B - 10 && f < B - 2) bas = Math.max(bas, interpolate(f, [B - 10, B - 2], [-80, 2000], { easing: pese }));
    else if (f >= B - 2 && f < B + 2) bas = 2000;
    else if (f >= B + 2 && f < B + 13) bas = Math.max(bas, interpolate(f, [B + 2, B + 13], [2000, -80], { easing: Easing.inOut(Easing.cubic) }));
  }
  return bas;
};

export const SoldesVintage: React.FC<SoldesVintageProps> = ({ mode, deals, hero, scenes }) => {
  const f = useCurrentFrame();
  const limites: number[] = [];
  let debut = 0;
  const sequences = scenes.map((s, n) => {
    const from = debut;
    debut += s.frames;
    if (n > 0) limites.push(from);
    let contenu: React.ReactNode = null;
    if (s.id === "accroche") contenu = <Accroche mode={mode} deal={deals[hero] || deals[0]} duree={s.frames} />;
    else if (/^o\d+$/.test(s.id)) {
      const i = Number(s.id.slice(1)) - 1;
      if (deals[i]) contenu = <Offre deal={deals[i]} index={i} total={deals.length} prix={s.prix ?? Math.round(s.frames * 0.45)} duree={s.frames} />;
    }
    return <Sequence key={s.id} from={from} durationInFrames={s.frames}>{contenu}</Sequence>;
  });
  return (
    <AbsoluteFill style={{ background: PAPIER }}>
      <Fond />
      {sequences}
      <Store bas={basDuStore(f, limites)} />
    </AbsoluteFill>
  );
};
