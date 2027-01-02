/**
 * Campagne des soldes en deux épisodes (brief de Goldy du 27/12, 19 h 48).
 *
 * Épisode 1 « Les soldes arrivent… » (1er → 5 janvier, ~18 s) : la boutique se prépare, de nuit.
 *   Vitrine fermée, enseigne qui clignote puis s'allume, calendrier, compte à rebours, vitrine en avant-première
 *   (produits sans prix : rien n'est promis), puis la boutique refermée avec sa pancarte d'ouverture.
 * Épisode 2 « C'est parti ! » (dès le 6 janvier, ~29 s) : reprend exactement le dernier plan de l'épisode 1.
 *   Clochette, store relevé d'un coup, ampoules en cascade, rayons qui accélèrent, offre vedette avant 2 s,
 *   5 offres aux entrées et transitions variées, vitrine qui se remplit, signature.
 *
 * Même univers « affiche imprimée 1955 » : tous les éléments validés viennent de SoldesVintage.tsx.
 * Épisode 1 = nuit (trame sombre, lumières découpées), fondus et iris lents.
 * Épisode 2 = plein jour, coupes franches : balayage, store, déchirure.
 */
import React, { useMemo } from "react";
import { AbsoluteFill, Easing, Sequence, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import type { SoldesDeal } from "./SoldesVoix";
import {
  Defs, Fond, Mannequin, Sacs, Colle, EtiquetteAttachee, Surtitre, Prix, Plan, Ruban, Vitrine, Fin, Offre, Store, ProduitEntrant,
  k, amorti, euros, TAU, PAPIER, CARTON, ROUGE, BORDEAUX, OCRE, NOIR, ENCRE, GOTHIC, SCRIPT, PRIX, JOST, ITALIQUE,
  type EntreeProduit, type Pose, type Reaction,
} from "./SoldesVintage";

const NOIR_NUIT = "#17110f";
/** Suit une suite de cibles [instant, valeur] : chaque changement est amorti (léger dépassement, puis il se pose). */
const suit = (f: number, cibles: Array<[number, number]>, depart: number, d = 9) =>
  cibles.reduce((v, [t, a], i) => v + (a - (i ? cibles[i - 1][1] : depart)) * k(f, t, d, Easing.out(Easing.back(1.5))), depart);
/** Caméra tenue à l'épaule, très calme : continue de l'épisode 1 à l'épisode 2 (t en images depuis le début de la campagne). */
const Camera: React.FC<{ t: number; children: React.ReactNode }> = ({ t, children }) => {
  const dx = 5 * Math.sin((TAU * t) / 219) + 2 * Math.sin((TAU * t) / 97 + 0.7);
  const dy = 4 * Math.sin((TAU * t) / 177 + 1.1);
  const r = 0.12 * Math.sin((TAU * t) / 273 + 0.4);
  return <AbsoluteFill style={{ transform: `translate(${dx.toFixed(2)}px, ${dy.toFixed(2)}px) rotate(${r.toFixed(3)}deg) scale(1.018)`, transformOrigin: "540px 960px" }}>{children}</AbsoluteFill>;
};
/** Profondeur : l'intérieur de la boutique (plus loin) bouge moins que la façade. */
const Profondeur: React.FC<{ echelle: number; children: React.ReactNode }> = ({ echelle, children }) => (
  <AbsoluteFill style={{ transform: `scale(${echelle.toFixed(4)})`, transformOrigin: "540px 1080px" }}>{children}</AbsoluteFill>
);
const angleRayons = (f: number, vitesse = 1) => (f * vitesse * (360 / 22)) / 240;

// ── Lumière : la nuit est une trame sombre imprimée, les lumières y sont découpées ──
type Lumiere = { d: string; force?: number };
const cone = (xa: number, xb: number, y: number, xc: number, xd: number, y2: number) => `M${xa} ${y} L${xb} ${y} L${xd} ${y2} L${xc} ${y2} Z`;
const ovale = (cx: number, cy: number, rx: number, ry: number) => `M${cx - rx} ${cy} a${rx} ${ry} 0 1 0 ${2 * rx} 0 a${rx} ${ry} 0 1 0 ${-2 * rx} 0 Z`;
const pave = (x: number, y: number, w: number, h: number) => `M${x} ${y} h${w} v${h} h${-w} Z`;

const Nuit: React.FC<{ id: string; force: number; lumieres?: Lumiere[] }> = ({ id, force, lumieres = [] }) => {
  if (force <= 0.002) return null;
  return (
    <svg width="1080" height="1920" style={{ position: "absolute", left: 0, top: 0, mixBlendMode: "multiply", pointerEvents: "none" }}>
      <defs>
        <pattern id={`nt-${id}`} width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><circle cx="4" cy="4" r="2.3" fill="#120d14" /></pattern>
        <filter id={`nf-${id}`} x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="16" /></filter>
        <mask id={`nm-${id}`} maskUnits="userSpaceOnUse" x="0" y="0" width="1080" height="1920">
          <rect width="1080" height="1920" fill="#fff" />
          <g filter={`url(#nf-${id})`}>{lumieres.filter((l) => (l.force ?? 1) > 0.002).map((l, i) => <path key={i} d={l.d} fill="#000" fillOpacity={Math.min(1, l.force ?? 1)} />)}</g>
        </mask>
      </defs>
      <g mask={`url(#nm-${id})`} opacity={force}>
        <rect width="1080" height="1920" fill="#3a3040" />
        <rect width="1080" height="1920" fill={`url(#nt-${id})`} opacity={0.5} />
      </g>
    </svg>
  );
};

/** Halos : de petites auréoles chaudes, floues et transparentes, par-dessus la nuit (jamais éblouissantes). */
const Halos: React.FC<{ id: string; points: Array<[number, number, number, number?]> }> = ({ id, points }) => (
  points.length ? (
    <svg width="1080" height="1920" style={{ position: "absolute", left: 0, top: 0, mixBlendMode: "screen", pointerEvents: "none" }}>
      <defs><filter id={`hf-${id}`} x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="9" /></filter></defs>
      <g filter={`url(#hf-${id})`}>{points.map(([x, y, r, o], i) => <circle key={i} cx={x} cy={y} r={r} fill="#F6DFA0" opacity={o ?? 0.32} />)}</g>
    </svg>
  ) : null
);
/** Ampoules de l'enseigne allumées à cet instant (mêmes règles que l'enseigne). */
const ampoulesAllumees = (f: number, courant: number, cascade: number, chenillard?: boolean, Y = 236) => {
  const W = 840, H = 230, X = 120, NB = 24, res: Array<[number, number, number]> = [];
  for (let i = 0; i < NB; i++) {
    const haut = i < NB / 2, j = haut ? i : i - NB / 2, ordre = haut ? j : NB - 1 - i + NB / 2;
    if (courant > 0.5 && ordre < cascade * NB - 0.01 && (!chenillard || (Math.floor(f / 5) + j) % 4 !== 0)) res.push([X + 36 + j * ((W - 72) / (NB / 2 - 1)), Y + (haut ? 0 : H), 24]);
  }
  return res;
};

/** Fondu au noir (épisode 1 : la lumière s'éteint entre deux plans). */
const Fondu: React.FC<{ B: number; d?: number }> = ({ B, d = 7 }) => {
  const f = useCurrentFrame();
  const o = Math.max(0, 1 - Math.abs(f - B) / d);
  return o > 0 ? <AbsoluteFill style={{ background: NOIR_NUIT, opacity: o }} /> : null;
};

/** Iris de vieux film : le cercle se ferme sur un détail, se rouvre sur le plan suivant. */
const Iris: React.FC<{ B: number; d?: number; de: [number, number]; vers: [number, number] }> = ({ B, d = 11, de, vers }) => {
  const f = useCurrentFrame();
  const t = f - B;
  if (Math.abs(t) > d) return null;
  const r = Math.max(0.5, 1500 * Math.pow(Math.abs(t) / d, 1.5));
  const [cx, cy] = t < 0 ? de : vers;
  const trou = `M${cx - r} ${cy} a${r} ${r} 0 1 0 ${2 * r} 0 a${r} ${r} 0 1 0 ${-2 * r} 0 Z`;
  return (
    <svg width="1080" height="1920" style={{ position: "absolute", left: 0, top: 0 }}>
      <path d={`M-20 -20 H1100 V1940 H-20 Z ${trou}`} fill={NOIR_NUIT} fillRule="evenodd" />
      <path d={trou} fill="none" stroke={OCRE} strokeWidth={5} opacity={0.8} />
    </svg>
  );
};

/** Suspension émaillée (décor des plans intérieurs de l'épisode 1). */
const Lampe: React.FC<{ x: number; y: number; allumee: number }> = ({ x, y, allumee }) => (
  <g>
    <path d={`M${x} -20 L${x} ${y - 46}`} stroke={ENCRE} strokeWidth={3} />
    <path d={`M${x - 16} ${y - 50} L${x + 16} ${y - 50} L${x + 20} ${y - 30} L${x - 20} ${y - 30} Z`} fill={NOIR} />
    <path d={`M${x - 20} ${y - 30} C${x - 40} ${y - 20} ${x - 70} ${y} ${x - 86} ${y + 18} L${x + 86} ${y + 18} C${x + 70} ${y} ${x + 40} ${y - 20} ${x + 20} ${y - 30} Z`}
      fill={NOIR} stroke={ENCRE} strokeWidth={2.4} filter="url(#encre)" />
    <path d={`M${x - 86} ${y + 18} L${x + 86} ${y + 18}`} stroke={OCRE} strokeWidth={5} />
    <ellipse cx={x} cy={y + 22} rx="22" ry="12" fill={allumee > 0.5 ? "#F8EBC0" : "#6b5a40"} stroke={ENCRE} strokeWidth={2} />
  </g>
);

// ── L'enseigne lumineuse (celle de la fin, rendue pilotable : panne, cascade, chenillard) ──
const Enseigne: React.FC<{ Y?: number; courant: number; cascade: number; or: number; chenillard?: boolean }> = ({ Y = 236, courant, cascade, or, chenillard }) => {
  const f = useCurrentFrame();
  const W = 840, H = 230, X = 120, NB = 24;
  const ampoules = Array.from({ length: NB }, (_, i) => {
    const haut = i < NB / 2;
    const j = haut ? i : i - NB / 2;
    const bx = 36 + j * ((W - 72) / (NB / 2 - 1));
    const by = haut ? 0 : H;
    const ordre = haut ? j : NB - 1 - i + NB / 2;
    const allumee = courant > 0.5 && ordre < cascade * NB - 0.01 && (!chenillard || (Math.floor(f / 5) + j) % 4 !== 0);
    return (
      <g key={i}>
        <circle cx={bx} cy={by} r="11" fill={allumee ? "#F8EBC0" : "#6b5a40"} stroke={ENCRE} strokeWidth={2} />
        {allumee ? [0, 1, 2, 3, 4, 5, 6, 7].map((q) => {
          const an = (q * Math.PI) / 4 + 0.3;
          return <path key={q} d={`M${(bx + 16 * Math.cos(an)).toFixed(1)} ${(by + 16 * Math.sin(an)).toFixed(1)} L${(bx + 24 * Math.cos(an)).toFixed(1)} ${(by + 24 * Math.sin(an)).toFixed(1)}`}
            stroke={OCRE} strokeWidth={2.4} strokeLinecap="round" />;
        }) : null}
      </g>
    );
  });
  const lum = courant > 0.5 ? 1 : 0;
  return (
    <g>
      <path d={`M${X + 200} ${Y - 300} L${X + 200} ${Y} M${X + W - 200} ${Y - 300} L${X + W - 200} ${Y}`} stroke={ENCRE} strokeWidth={4} strokeDasharray="10 6" filter="url(#trait)" />
      <rect x={X + 8} y={Y + 10} width={W} height={H} rx="16" fill={ENCRE} opacity={0.25} />
      <rect x={X} y={Y} width={W} height={H} rx="16" fill={NOIR} filter="url(#encre)" />
      <rect x={X + 16} y={Y + 16} width={W - 32} height={H - 32} rx="10" fill="none" stroke={OCRE} strokeWidth={4} filter="url(#trait)" />
      <svg x={X + 80} y={Y + 62} width={W - 160} height={68} viewBox="155 266 649 65" preserveAspectRatio="xMidYMid meet">
        <defs><clipPath id="dorure-enseigne"><rect x="155" y="250" width={(649 * Math.max(0.0001, or)).toFixed(1)} height="100" /></clipPath></defs>
        <image href={staticFile("logo.png")} width={960} height={614} opacity={0.16}
          style={{ filter: "invert(1) sepia(0.8) saturate(2.6) hue-rotate(2deg) brightness(0.95)", mixBlendMode: "screen" }} />
        <image href={staticFile("logo.png")} width={960} height={614} clipPath="url(#dorure-enseigne)" opacity={lum}
          style={{ filter: "invert(1) sepia(0.8) saturate(2.6) hue-rotate(2deg) brightness(0.95)", mixBlendMode: "screen" }} />
      </svg>
      <text x="540" y={Y + 172} textAnchor="middle" fontFamily={JOST} fontWeight={600} fontSize="24" letterSpacing="10" fill={OCRE} opacity={0.25 + 0.75 * lum * Math.min(1, or)}>LES MEILLEURES PROMOS</text>
      <g transform={`translate(${X} ${Y})`}>{ampoules}</g>
    </g>
  );
};

// ── La devanture : enseigne, boiseries, store, affiche, pancarte, clochette ──
const FEN = { x: 73, y: 573, w: 934, h: 1014 }; // la vitre, à l'intérieur du cadre
type EtatDevanture = {
  z: number; rideau: number; angle: number; courant: number; cascade: number; or: number; chenillard?: boolean;
  ecrit: number; points: number; pancarte: number; face: number; balance: number; bandeau: number; cloche: number;
  nuit: number; lumiere: number;
  /** épisode 2 : la pancarte est accrochée au store et remonte avec lui */
  pancarteSuit?: boolean;
  /** épisode 1 : la clochette tinte doucement à la fin (signature sonore commune), puis s'immobilise avant le raccord */
  tinte?: number; forceTinte?: number;
  /** épisode 1 : impulsion du bandeau d'appel à l'action (0 → 1 → 0) et rebond de la flèche « lien en bio » */
  appel?: number; fleche?: number;
  /** version publicitaire de l'épisode 1 : la promesse sous le titre (0 → 1), et le bandeau sans « lien en bio » (bouton des plateformes) */
  promesse?: number; pub?: boolean;
  /** reflet lumineux qui balaie le bandeau d'appel à l'action (position 0 → 1, absent = aucun) */
  reflet?: number;
  /** épisode 2 (lancement) : l'affiche du store annonce « Les soldes sont ouverts ! » (plus rien de l'attente : ni « arrivent », ni alerte, ni date) */
  ouverts?: boolean;
};

const Pancarte: React.FC<{ apparait: number; face: number; balance: number }> = ({ apparait, face, balance }) => {
  if (apparait <= 0) return null;
  const chute = (1 - apparait) * -520;
  const sx = Math.max(0.02, Math.abs(Math.cos(Math.PI * face)));
  const ouvert = face >= 0.5;
  return (
    <g transform={`translate(540 ${(588 + chute).toFixed(1)}) rotate(${balance.toFixed(3)})`}>
      <path d="M-160 -2 L-200 52 M160 -2 L200 52" stroke={ENCRE} strokeWidth={3} />
      <circle cx="-160" cy="-2" r="7" fill={OCRE} stroke={ENCRE} strokeWidth={2} /><circle cx="160" cy="-2" r="7" fill={OCRE} stroke={ENCRE} strokeWidth={2} />
      <g transform={`scale(${sx.toFixed(4)} 1)`}>
        <rect x="-232" y="56" width="480" height="292" rx="14" fill={ENCRE} opacity={0.25} />
        <rect x="-240" y="48" width="480" height="292" rx="14" fill={CARTON} stroke={ENCRE} strokeWidth={3} filter="url(#trait)" />
        <rect x="-228" y="60" width="456" height="268" rx="9" fill="none" stroke={OCRE} strokeWidth={3} />
        <circle cx="-200" cy="62" r="6" fill="#3a2f25" /><circle cx="200" cy="62" r="6" fill="#3a2f25" />
        <rect x="-228" y="74" width="456" height="50" fill={ROUGE} filter="url(#encre)" />
        {ouvert ? (
          <g>
            <text x="0" y="109" textAnchor="middle" fontFamily={JOST} fontWeight={700} fontSize="22" letterSpacing="6" fill={PAPIER}>SOLDES D'HIVER</text>
            <text x="5" y="250" textAnchor="middle" fontFamily={PRIX} fontSize="76" fill={NOIR}>OUVERT</text>
            <text x="0" y="245" textAnchor="middle" fontFamily={PRIX} fontSize="76" fill={ROUGE}>OUVERT</text>
            <text x="0" y="308" textAnchor="middle" fontFamily={JOST} fontWeight={700} fontSize="24" letterSpacing="5" fill={NOIR}>ENTREZ !</text>
          </g>
        ) : (
          <g>
            <text x="0" y="108" textAnchor="middle" fontFamily={JOST} fontWeight={700} fontSize="21" letterSpacing="5" fill={PAPIER}>ON PRÉPARE LES SOLDES</text>
            <text x="0" y="192" textAnchor="middle" fontFamily={SCRIPT} fontSize="76" fill={ROUGE}>Ouverture</text>
            <text x="0" y="258" textAnchor="middle" fontFamily={GOTHIC} fontSize="66" letterSpacing="2" fill={NOIR}>MERCREDI 6 JANVIER</text>
            <text x="4" y="318" textAnchor="middle" fontFamily={PRIX} fontSize="50" fill={OCRE}>DÈS 8 H</text>
            <text x="0" y="314" textAnchor="middle" fontFamily={PRIX} fontSize="50" fill={NOIR}>DÈS 8 H</text>
          </g>
        )}
      </g>
    </g>
  );
};

/** Clochette de porte sur sa potence (épisode 2 : elle sonne l'ouverture, c'est la signature sonore commune). */
const Clochette: React.FC<{ depuis: number; force?: number }> = ({ depuis, force = 1 }) => {
  const angle = depuis >= 0 ? force * amorti(depuis / 30, 24, 0.24, 0.45) : 0;
  const vibre = depuis >= 0 && depuis < 16 * force;
  return (
    <g>
      <path d="M1012 590 L960 590 C946 590 944 606 958 608" fill="none" stroke={ENCRE} strokeWidth={6} strokeLinecap="round" filter="url(#trait)" />
      <g transform={`rotate(${angle.toFixed(2)} 952 612)`}>
        <path d="M952 612 L952 626" stroke={ENCRE} strokeWidth={3} />
        <path d="M952 624 C934 624 930 646 928 664 C926 676 920 682 916 686 L988 686 C984 682 978 676 976 664 C974 646 970 624 952 624 Z" fill={OCRE} stroke={ENCRE} strokeWidth={3} filter="url(#trait)" />
        <path d="M940 640 C936 652 935 666 934 676" stroke="#F3E2B0" strokeWidth={3} strokeLinecap="round" opacity={0.8} />
        <circle cx="952" cy="692" r="7" fill={NOIR} />
      </g>
      {vibre ? [-1, 1].map((c) => [0, 1, 2].map((i) => (
        <path key={`${c}${i}`} d={`M${952 + c * (48 + i * 4)} ${636 + i * 22} l${c * 22} ${-6 + i * 6}`} stroke={ROUGE} strokeWidth={5} strokeLinecap="round" opacity={1 - depuis / 16} />
      ))) : null}
    </g>
  );
};

const Devanture: React.FC<{ e: EtatDevanture; sacs?: boolean }> = ({ e, sacs = true }) => {
  const f = useCurrentFrame();
  const trou = `M0 0H1080V1920H0Z M${FEN.x} ${FEN.y}V${FEN.y + FEN.h}H${FEN.x + FEN.w}V${FEN.y}Z`;
  const bas = FEN.y + FEN.h * e.rideau;
  const n = 9, lg = FEN.w / n;
  const decale = bas - (FEN.y + FEN.h); // l'affiche est collée sur le store : elle monte avec lui
  const ecrit1 = Math.min(1, e.ecrit / 0.5), ecrit2 = Math.max(0, Math.min(1, (e.ecrit - 0.45) / 0.55));
  const masque = (id: string, v: number) => (
    <>
      <linearGradient id={`pl-${id}`} x1="0" x2="1" y1="0" y2="0">
        <stop offset={Math.max(0, v - 0.04)} stopColor="#fff" /><stop offset={Math.min(1, v + 0.001)} stopColor="#000" />
      </linearGradient>
      <mask id={id} maskUnits="userSpaceOnUse" x="-60" y="-200" width="1000" height="300">
        <rect x="-60" y="-200" width="1000" height="300" fill={`url(#pl-${id})`} transform="skewX(-14)" />
      </mask>
    </>
  );
  return (
    <AbsoluteFill style={{ transform: `scale(${e.z.toFixed(4)})`, transformOrigin: "540px 1080px" }}>
      <AbsoluteFill style={{ clipPath: `path(evenodd, '${trou}')` }}><Fond angle={e.angle} /></AbsoluteFill>
      <svg width="1080" height="1920" style={{ position: "absolute", left: 0, top: 0, overflow: "visible" }}>
        <Defs />
        <defs><clipPath id="vitre"><rect x={FEN.x} y={FEN.y} width={FEN.w} height={FEN.h} /></clipPath></defs>
        {/* boiseries peintes : pilastres, corniche, soubassement, trottoir */}
        <path d="M0 520 H58 V1720 H0 Z M1022 520 H1080 V1720 H1022 Z" fill={BORDEAUX} filter="url(#encre)" style={{ mixBlendMode: "multiply" }} />
        <path d="M18 600 V1680 M1062 600 V1680" stroke={OCRE} strokeWidth={3} />
        <rect x="-10" y="506" width="1100" height="56" fill={NOIR} filter="url(#encre)" />
        <path d="M-10 550 H1090" stroke={OCRE} strokeWidth={4} />
        <rect x="58" y="1600" width="964" height="120" fill={BORDEAUX} filter="url(#encre)" style={{ mixBlendMode: "multiply" }} />
        <rect x="90" y="1622" width="420" height="76" fill="none" stroke={OCRE} strokeWidth={3} /><rect x="570" y="1622" width="420" height="76" fill="none" stroke={OCRE} strokeWidth={3} />
        <rect x="-10" y="1720" width="1100" height="220" fill="url(#trame)" opacity={0.2} />
        <path d="M-10 1720 H1090 M-10 1790 H1090" stroke={ENCRE} strokeWidth={3} filter="url(#trait)" />
        {/* le store rayé, dans la vitre */}
        {e.rideau > 0.001 ? (
          <g clipPath="url(#vitre)">
            <rect x={FEN.x} y={FEN.y - 40} width={FEN.w} height={bas - FEN.y + 40} fill="url(#papierfond)" />
            {Array.from({ length: n }, (_, i) => (i % 2 === 0 ? <rect key={i} x={FEN.x + i * lg} y={FEN.y - 40} width={lg} height={bas - FEN.y + 40} fill={ROUGE} filter="url(#encre)" style={{ mixBlendMode: "multiply" }} /> : null))}
            {Array.from({ length: Math.ceil(FEN.h / 46) }, (_, i) => {
              const y = bas - 18 - i * 46;
              return y > FEN.y ? <path key={`l${i}`} d={`M${FEN.x} ${y} H${FEN.x + FEN.w}`} stroke={ENCRE} strokeWidth={1.6} opacity={0.3} /> : null;
            })}
            {Array.from({ length: n }, (_, i) => (
              <path key={`f${i}`} d={`M${FEN.x + i * lg} ${bas - 2} Q${FEN.x + (i + 0.5) * lg} ${bas + 44} ${FEN.x + (i + 1) * lg} ${bas - 2} Z`} fill={i % 2 === 0 ? ROUGE : "url(#papierfond)"} stroke={ENCRE} strokeWidth={2.6} filter="url(#trait)" />
            ))}
            <rect x={FEN.x} y={FEN.y} width={FEN.w} height="60" fill="url(#trame)" opacity={0.3} />
          </g>
        ) : null}
        {/* reflets peints sur la vitre (visibles quand le store est levé) */}
        {e.rideau < 0.999 ? (
          <g clipPath="url(#vitre)" opacity={(1 - e.rideau) * (0.5 + 0.5 * Math.min(1, e.nuit / 0.6))}>
            <path d="M112 590 L300 590 L120 1180 L86 1180 Z M330 590 L392 590 L210 1180 L170 1180 Z M760 1250 L860 1250 L740 1590 L690 1590 Z" fill="#F6EFDF" opacity={0.2} filter="url(#trait)" />
            <path d="M900 600 L1000 600 L1000 760 Z" fill="#F6EFDF" opacity={0.12} />
          </g>
        ) : null}
        {/* le cadre de la vitrine */}
        <rect x="60" y="560" width="960" height="1040" fill="none" stroke={NOIR} strokeWidth={26} filter="url(#encre)" />
        <rect x="46" y="546" width="988" height="1068" fill="none" stroke={ENCRE} strokeWidth={3} filter="url(#trait)" />
        <Enseigne courant={e.courant} cascade={e.cascade} or={e.or} chenillard={e.chenillard} />
        <Clochette depuis={e.cloche >= 0 ? e.cloche : e.tinte ?? -1} force={e.cloche >= 0 ? 1 : e.forceTinte ?? 1} />
        {sacs ? <Sacs x={790} y={1052} s={0.95} /> : null}
      </svg>
      {/* l'affiche collée sur le store fermé : « Les soldes arrivent… », puis le bandeau d'appel à l'action */}
      {e.rideau > 0.3 ? (
        <div style={{ position: "absolute", left: FEN.x, top: FEN.y, width: FEN.w, height: FEN.h, overflow: "hidden" }}>
        <div style={{ position: "absolute", left: 96 - FEN.x, top: 952 - FEN.y, width: 888, height: 540, transform: `translateY(${decale.toFixed(1)}px) rotate(-1.2deg)` }}>
          <svg width="888" height="540" style={{ position: "absolute", left: 0, top: 0, overflow: "visible" }}>
            <defs>{masque("aff-les", ecrit1)}{masque("aff-arr", ecrit2)}</defs>
            <path d="M10 12 L880 18 L874 530 L14 524 Z" fill={ENCRE} opacity={0.25} />
            <path d="M0 0 L878 6 L872 520 L4 516 Z" fill={CARTON} stroke={ENCRE} strokeWidth={2.4} filter="url(#trait)" />
            <rect x="-20" y="-14" width="120" height="34" fill={OCRE} opacity={0.55} transform="rotate(-24 40 4)" />
            <rect x="790" y="-10" width="120" height="34" fill={OCRE} opacity={0.55} transform="rotate(22 850 8)" />
            <g transform="translate(46 176) rotate(-4)">
              <g mask="url(#aff-les)">
                <text x="8" y="7" fontFamily={SCRIPT} fontSize="172" fill={NOIR} filter="url(#encre)" style={{ mixBlendMode: "multiply" }}>Les soldes</text>
                <text x="0" y="0" fontFamily={SCRIPT} fontSize="172" fill={ROUGE} filter="url(#encre)">Les soldes</text>
              </g>
            </g>
            {e.ouverts ? (
              <g transform="translate(444 372) rotate(-4)">
                <text x="6" y="6" textAnchor="middle" fontFamily={GOTHIC} fontSize="150" letterSpacing="2" fill={NOIR} filter="url(#encre)" style={{ mixBlendMode: "multiply" }}>SONT OUVERTS !</text>
                <text x="0" y="0" textAnchor="middle" fontFamily={GOTHIC} fontSize="150" letterSpacing="2" fill={ROUGE} filter="url(#encre)">SONT OUVERTS !</text>
              </g>
            ) : (
            <g transform="translate(250 292) rotate(-4)">
              <g mask="url(#aff-arr)">
                <text x="7" y="6" fontFamily={SCRIPT} fontSize="142" fill={OCRE} filter="url(#encre)" style={{ mixBlendMode: "multiply" }}>arrivent</text>
                <text x="0" y="0" fontFamily={SCRIPT} fontSize="142" fill={NOIR} filter="url(#encre)">arrivent</text>
              </g>
              {[0, 1, 2].map((i) => <circle key={i} cx={402 + i * 30} cy={-4} r="8.5" fill={NOIR} opacity={e.points > i ? 1 : 0} />)}
            </g>
            )}
          </svg>
          {(e.promesse ?? 0) > 0 && e.bandeau <= 0 ? (
            <div style={{ position: "absolute", left: 0, right: 0, top: 340, textAlign: "center", fontFamily: GOTHIC, fontSize: 66, lineHeight: 1.08, letterSpacing: "0.03em", textTransform: "uppercase",
              opacity: Math.min(1, (e.promesse ?? 0) * 2), transform: `rotate(1deg) scale(${(1.08 - 0.08 * (e.promesse ?? 0)).toFixed(4)})` }}>
              <div style={{ color: NOIR, fontSize: 60 }}>Vos boutiques préférées.</div>
              <div style={{ color: ROUGE, fontSize: 84, lineHeight: 1 }}>Une seule adresse.</div>
            </div>
          ) : null}
          {e.bandeau > 0 ? (
            <div style={{ position: "absolute", left: 30, top: 322, width: 820, height: 186, opacity: Math.min(1, e.bandeau * 3),
              transform: `rotate(${(1.4 + 3 * (1 - e.bandeau)).toFixed(2)}deg) scale(${((e.pub ? 1.07 : 1) + 0.08 * (1 - e.bandeau) + 0.045 * (e.appel ?? 0)).toFixed(4)})`, transformOrigin: "50% 50%" }}>
              <svg width="820" height="186" style={{ position: "absolute", left: 0, top: 0, overflow: "visible" }}>
                <path d="M6 8 L826 12 L822 192 L10 190 Z" fill={ENCRE} opacity={0.22} />
                <path d="M0 0 L820 4 L816 186 L4 182 Z" fill={PAPIER} stroke={ENCRE} strokeWidth={2.2} filter="url(#trait)" />
                <path d="M4 6 L818 10" stroke={ROUGE} strokeWidth={8} />
              </svg>
              <div style={e.pub ? { position: "absolute", left: 18, top: 14, padding: "6px 16px 0", background: NOIR, fontFamily: GOTHIC, fontSize: 64, lineHeight: 1, letterSpacing: "0.03em", textTransform: "uppercase", color: "#FBF6EA", whiteSpace: "nowrap" }
                : { position: "absolute", left: 30, top: 18, fontFamily: GOTHIC, fontSize: 64, lineHeight: 1, letterSpacing: "0.03em", textTransform: "uppercase", color: NOIR, whiteSpace: "nowrap" }}>
                Activez votre alerte <span style={{ color: e.pub ? "#F1C66B" : ROUGE }}>{e.pub ? "gratuite" : "soldes"}</span>
              </div>
              <Ruban x={56} y={e.pub ? 92 : 90} texte="GOLDEALSCLUB.COM" deroule={Math.min(1, e.bandeau * 1.4)} police={GOTHIC} poids={400} taille={e.pub ? 62 : 54} hauteur={e.pub ? 76 : 70} espace="0.02em" marge={28} />
              {e.pub && e.reflet !== undefined && e.reflet >= 0 && e.reflet <= 1 ? (
                <div style={{ position: "absolute", inset: 0, overflow: "hidden", pointerEvents: "none", mixBlendMode: "screen" }}>
                  <div style={{ position: "absolute", top: -40, bottom: -40, width: 120, left: `${(-15 + 130 * e.reflet).toFixed(1)}%`, transform: "skewX(-20deg)",
                    background: "linear-gradient(90deg, rgba(255,240,200,0) 0%, rgba(255,240,200,.55) 50%, rgba(255,240,200,0) 100%)" }} />
                </div>
              ) : null}
              <div style={{ position: "absolute", left: e.pub ? 548 : 504, top: e.pub ? 118 : 110, display: "inline-flex", alignItems: "center", gap: 10, fontFamily: JOST, fontWeight: 700, fontSize: e.pub ? 28 : 34,
                letterSpacing: e.pub ? "0.08em" : "0.12em", textTransform: "uppercase", color: NOIR, borderBottom: `5px solid ${ROUGE}`, paddingBottom: 4, whiteSpace: "nowrap" }}>
                {e.pub ? "Un seul e-mail" : "Lien en bio"}
                {e.pub ? null : <svg width="28" height="28" viewBox="0 0 34 34" style={{ overflow: "visible", transform: `translateY(${(-9 * (e.fleche ?? 0)).toFixed(1)}px)` }}><path d="M17 30 L17 6 M6 16 L17 5 L28 16" fill="none" stroke={ROUGE} strokeWidth={5} strokeLinecap="round" strokeLinejoin="round" /></svg>}
              </div>
            </div>
          ) : null}
        </div>
        </div>
      ) : null}
      <svg width="1080" height="1920" style={{ position: "absolute", left: 0, top: 0, overflow: "visible" }}>
        {e.pancarteSuit ? (
          <g clipPath="url(#vitre-pancarte)">
            <defs><clipPath id="vitre-pancarte"><rect x={FEN.x} y={FEN.y} width={FEN.w} height={FEN.h} /></clipPath></defs>
            <g transform={`translate(0 ${decale.toFixed(1)})`}><Pancarte apparait={e.pancarte} face={e.face} balance={e.balance} /></g>
          </g>
        ) : <Pancarte apparait={e.pancarte} face={e.face} balance={e.balance} />}
      </svg>
      <Nuit id="devanture" force={e.nuit} lumieres={[
        { d: pave(90, 196, 900, 320), force: e.courant > 0.5 ? 0.95 : 0 },
        { d: cone(150, 930, 470, 30, 1050, 1740), force: 0.86 * e.lumiere },
        { d: ovale(540, 1820, 560, 120), force: 0.5 * e.lumiere },
      ]} />
      {e.nuit > 0.05 ? <Halos id="devanture" points={[...ampoulesAllumees(f, e.courant, e.cascade, e.chenillard), ...(e.courant > 0.5 ? [[540, 350, 380, 0.07 * Math.min(1, e.cascade * 2)] as [number, number, number, number]] : [])]} /> : null}
    </AbsoluteFill>
  );
};

// ── Épisode 1, plan 2 : le calendrier à effeuiller jusqu'au 6 janvier ──
const JOURS = ["", "VENDREDI", "SAMEDI", "DIMANCHE", "LUNDI", "MARDI", "MERCREDI"];
const PageCalendrier: React.FC<{ jour: number }> = ({ jour }) => (
  <g>
    <rect x="0" y="0" width="396" height="586" fill={CARTON} stroke={ENCRE} strokeWidth={2} />
    <rect x="0" y="0" width="396" height="84" fill={ROUGE} filter="url(#encre)" />
    <text x="198" y="56" textAnchor="middle" fontFamily={JOST} fontWeight={700} fontSize="36" letterSpacing="7" fill={PAPIER}>{JOURS[jour]}</text>
    <text x="205" y="404" textAnchor="middle" fontFamily={PRIX} fontSize="300" fill={OCRE}>{jour}</text>
    <text x="198" y="398" textAnchor="middle" fontFamily={PRIX} fontSize="300" fill={NOIR}>{jour}</text>
    <text x="198" y="500" textAnchor="middle" fontFamily={GOTHIC} fontSize="92" letterSpacing="4" fill={ROUGE}>JANVIER</text>
    <text x="198" y="548" textAnchor="middle" fontFamily={JOST} fontWeight={600} fontSize="24" letterSpacing="9" fill={NOIR}>2027</text>
  </g>
);

const Calendrier: React.FC<{ joursAvant: number; duree: number; rythme?: number; temps?: (f: number) => number; tampon8h?: string; tamponEchelle?: number; tamponPos?: [number, number] }> = ({ joursAvant, duree, rythme = 1, temps, tampon8h = "8 H", tamponEchelle = 1, tamponPos }) => {
  const f = temps ? temps(useCurrentFrame()) : useCurrentFrame() * rythme; // rythme / temps : même animation, recalée (version « présentation »)
  const J = joursAvant >= 1 ? Math.max(1, Math.min(5, Math.round(joursAvant))) : 5; // 0 = version intemporelle : toutes les pages jusqu'au 6
  const instants = [14, 26, 36, 44, 51].slice(5 - J);
  const premier = 6 - J;
  const X = 142, Y = 500;
  const pages: React.ReactNode[] = [];
  for (let d = 6; d >= premier; d--) {
    const idx = d - premier; // 0 = page du jour de diffusion
    const p = idx < J ? k(f, instants[idx], 9, Easing.in(Easing.quad)) : 0;
    if (p >= 1) continue;
    const th = p * Math.PI;
    const sy = Math.cos(th);
    pages.push(
      <g key={d} transform={`translate(${X} ${Y}) skewX(${(Math.sin(th) * -10).toFixed(2)}) scale(1 ${sy.toFixed(4)})`} opacity={p > 0.85 ? (1 - p) / 0.15 : 1}>
        {sy >= 0 ? <PageCalendrier jour={d} /> : <rect x="0" y="0" width="396" height="586" fill="#E6D8BA" stroke={ENCRE} strokeWidth={2} />}
      </g>,
    );
  }
  const crayon = k(f, 60, 12, Easing.inOut(Easing.quad));
  const tampon = k(f, 74, 5, Easing.out(Easing.cubic));
  const choc = k(f, 79, 4);
  const balance = amorti(f / 30, 1.2, 1.6, 1.2) + 0.5 * Math.sin((TAU * f) / 120);
  const tete = -7 + 0.9 * Math.sin((TAU * f) / 70) + (f > 74 ? amorti((f - 74) / 30, -3, 0.6, 0.3) : 0)
    + instants.slice(0, J).reduce((v, t, i) => v + (f >= t + 2 ? amorti((f - t - 2) / 30, i % 2 ? 1.6 : 2.2, 0.45, 0.4) : 0), 0) // chaque page qui tombe
    - 2.2 * k(f, 56, 12, Easing.inOut(Easing.sin)) + 2.2 * k(f, 90, 10, Easing.inOut(Easing.sin)); // il lève les yeux vers le 6 entouré
  return (
    <AbsoluteFill>
      <Plan duree={duree} profondeur={0.03}>
        <svg width="1080" height="1920" style={{ position: "absolute", left: 0, top: 0, overflow: "visible" }}>
          <Defs />
          <Lampe x={330} y={190} allumee={1} />
          <g transform={`rotate(${balance.toFixed(3)} 340 352)`}>
            <path d="M340 352 L130 400 M340 352 L550 400" stroke={ENCRE} strokeWidth={3} />
            <circle cx="340" cy="352" r="8" fill={OCRE} stroke={ENCRE} strokeWidth={2} />
            <rect x="128" y="408" width="440" height="710" rx="8" fill={ENCRE} opacity={0.28} />
            <rect x="120" y="400" width="440" height="710" rx="8" fill={BORDEAUX} stroke={ENCRE} strokeWidth={3} filter="url(#encre)" />
            <rect x="132" y="412" width="416" height="74" rx="4" fill={NOIR} />
            <svg x="162" y="428" width="356" height="42" viewBox="155 266 649 65" preserveAspectRatio="xMidYMid meet">
              <image href={staticFile("logo.png")} width={960} height={614} style={{ filter: "invert(1) sepia(0.8) saturate(2.6) hue-rotate(2deg) brightness(0.95)", mixBlendMode: "screen" }} />
            </svg>
            <rect x={X + 4} y={Y + 8} width="396" height="586" fill="#d9c9a6" stroke={ENCRE} strokeWidth={1.5} />
            <rect x={X + 2} y={Y + 4} width="396" height="586" fill="#e2d4b4" stroke={ENCRE} strokeWidth={1.5} />
            {pages}
            {/* le 6 entouré au crayon rouge, puis le coup de tampon */}
            <path d={`M${X + 198} ${Y + 108} C${X + 330} ${Y + 104} ${X + 356} ${Y + 236} ${X + 330} ${Y + 330} C${X + 300} ${Y + 436} ${X + 90} ${Y + 444} ${X + 62} ${Y + 320} C${X + 36} ${Y + 210} ${X + 96} ${Y + 112} ${X + 214} ${Y + 118}`}
              fill="none" stroke={ROUGE} strokeWidth={9} strokeLinecap="round" pathLength={1} strokeDasharray="1" strokeDashoffset={(1 - crayon).toFixed(3)} filter="url(#trait)" style={{ mixBlendMode: "multiply" }} />
            {tampon > 0 ? (
              <g transform={`translate(${tamponPos ? tamponPos[0] : X + 352} ${tamponPos ? tamponPos[1] : Y + 566}) rotate(${(-14 + 6 * (1 - tampon)).toFixed(2)}) scale(${(0.85 * tamponEchelle * (1 + 0.4 * (1 - tampon) - 0.06 * Math.sin(Math.PI * choc))).toFixed(4)})`}
                opacity={0.95 * Math.min(1, tampon * 2)} style={{ mixBlendMode: "multiply" }}>
                <defs><path id="cal-h" d="M-62 0 A62 62 0 0 1 62 0" /><path id="cal-b" d="M-70 0 A70 70 0 0 0 70 0" /></defs>
                <g filter="url(#encre)">
                  <circle r="80" fill="rgba(243,235,216,.75)" stroke={ROUGE} strokeWidth={6} /><circle r="52" fill="none" stroke={ROUGE} strokeWidth={2.4} />
                  <text textAnchor="middle" fontFamily={JOST} fontWeight={700} fontSize="15" letterSpacing="2.5" fill={ROUGE}><textPath href="#cal-h" startOffset="50%">SOLDES D’HIVER</textPath></text>
                  <text textAnchor="middle" fontFamily={JOST} fontWeight={700} fontSize="15" letterSpacing="2.5" fill={ROUGE}><textPath href="#cal-b" startOffset="50%">GOLDEALS CLUB</textPath></text>
                  <text y={tampon8h.length > 4 ? 12 : 15} textAnchor="middle" fontFamily={GOTHIC} fontSize={tampon8h.length > 4 ? 34 : 46} fill={ROUGE}>{tampon8h}</text>
                </g>
              </g>
            ) : null}
          </g>
        </svg>
      </Plan>
      <Plan duree={duree} profondeur={0.045}>
        <svg width="1080" height="1920" style={{ position: "absolute", left: 0, top: 0, overflow: "visible" }}>
          <Defs />
          <Mannequin x={600} y={960} s={1} entree={-60} tete={tete} reactions={[79]} inclinaison={-1.6 * k(f, 4, 40, Easing.inOut(Easing.sin)) - 0.5 * Math.sin((TAU * f) / 90)} />
        </svg>
      </Plan>
      <Nuit id="calendrier" force={0.6} lumieres={[
        { d: cone(250, 410, 230, 70, 640, 1150), force: 0.92 },
        { d: ovale(830, 1360, 300, 520), force: 0.55 },
      ]} />
      <Halos id="calendrier" points={[[330, 212, 34, 0.45]]} />
    </AbsoluteFill>
  );
};

// ── Épisode 1, plan 3 : le compte à rebours mécanique ──
// joursAvant 5 … 1 : « Plus que / 5 jours / avant les soldes » (une vidéo par jour de diffusion, du 1er au 5 janvier).
// joursAvant 0 : version intemporelle, pour une vidéo diffusée plusieurs jours : « Rendez-vous / 6 janvier / mercredi dès 8 h ».
const CompteARebours: React.FC<{ joursAvant: number; duree: number; veille?: "compteur" | "demain"; rythme?: number }> = ({ joursAvant, duree, veille = "compteur", rythme = 1 }) => {
  const f = useCurrentFrame() * rythme;
  const intemporel = !(joursAvant >= 1);
  const J = intemporel ? 6 : Math.max(1, Math.min(9, Math.round(joursAvant)));
  // le chiffre défile mécaniquement jusqu'au bon jour (en descendant ; jusqu'au 6 en montant pour la date)
  const chiffres = intemporel ? [2, 3, 4, 5, 6] : Array.from({ length: Math.min(9, J + 4) - J + 1 }, (_, i) => Math.min(9, J + 4) - i);
  const crans = Array.from({ length: chiffres.length - 1 }, (_, i) => 10 + i * 8);
  const pos = crans.reduce((s, t) => s + k(f, t, 6, Easing.out(Easing.back(2.2))), 0);
  const H = 290, LW = 210;
  const dernierCran = crans[crans.length - 1] ?? 0;
  const pose = f >= dernierCran + 4;
  const mot = intemporel ? "JANVIER" : J > 1 ? "JOURS" : "JOUR";
  // le 5 janvier : « Plus que / 1 jour / c'est demain ! », ou bien « C'est / demain ! » (le chiffre tombe à 1, puis la plaque bascule sur « DEMAIN ! »)
  const demain = !intemporel && J === 1 && veille === "demain";
  const titre = intemporel ? "Rendez-vous" : demain ? "C’est" : "Plus que";
  const dessous = intemporel || demain ? "MERCREDI DÈS 8 H" : J === 1 ? "C’EST DEMAIN\u00a0!" : "AVANT LES SOLDES";
  const bascule = demain ? k(f, dernierCran + 10, 8, Easing.inOut(Easing.cubic)) : 0; // 0 → 1 : la plaque tourne sur elle-même
  // le mot (« jours ») s'imprime quand le chiffre se pose ; sa largeur suit sa longueur
  const imprime = k(f, dernierCran + 2, 7, Easing.out(Easing.cubic));
  const tete = -10 + (pose ? amorti((f - dernierCran - 4) / 30, -3, 0.5, 0.3) : 0) + 1.2 * Math.sin((TAU * f) / 60)
    + 2.5 * k(f, dernierCran + 8, 10, Easing.inOut(Easing.sin)) - 2.5 * k(f, dernierCran + 30, 12, Easing.inOut(Easing.sin)); // il baisse les yeux vers « avant les soldes », puis revient
  return (
    <AbsoluteFill>
      <Plan duree={duree} profondeur={0.03}>
        <svg width="1080" height="1920" style={{ position: "absolute", left: 0, top: 0, overflow: "visible" }}><Defs /><Lampe x={540} y={150} allumee={1} /></svg>
        <div style={{ position: "absolute", left: 0, right: 0, top: 214, textAlign: "center", fontFamily: SCRIPT, fontSize: 120, lineHeight: 1.1, color: ROUGE, textShadow: `6px 5px 0 ${NOIR}`,
          clipPath: `inset(-20% ${((1 - k(f, 2, 12)) * 100).toFixed(1)}% -20% 0)` }}>{titre}</div>
        {/* le boîtier du compteur, vissé : le chiffre mécanique et le mot imprimé */}
        <div style={{ position: "absolute", left: 120, top: 390, width: 840, height: 390, borderRadius: 26, background: "#2a221a", boxShadow: `10px 12px 0 rgba(38,32,27,.3)`,
          border: `5px solid ${OCRE}`, display: "flex", alignItems: "center", justifyContent: "center", gap: 40 }}>
          {[[24, 24], [796, 24], [24, 344], [796, 344]].map(([x, y], i) => (
            <div key={i} style={{ position: "absolute", left: x, top: y, width: 14, height: 14, borderRadius: 7, background: OCRE }} />
          ))}
          {bascule > 0.5 ? (
            <div style={{ fontFamily: GOTHIC, fontSize: 236, lineHeight: 1, letterSpacing: "0.03em", color: "#F1C66B", textShadow: `6px 6px 0 ${ROUGE}`, whiteSpace: "nowrap",
              transform: `scaleY(${Math.max(0.02, (bascule - 0.5) * 2).toFixed(3)})` }}>DEMAIN&nbsp;!</div>
          ) : null}
          <div style={{ display: bascule > 0.5 ? "none" : "flex", alignItems: "center", gap: 40, transform: `scaleY(${Math.max(0.02, 1 - bascule * 2).toFixed(3)})` }}>
          <div style={{ width: LW, height: H, background: NOIR, borderRadius: 12, overflow: "hidden", position: "relative", boxShadow: `7px 8px 0 ${OCRE}`, flex: "none" }}>
            <div style={{ position: "absolute", left: 0, right: 0, top: 0, transform: `translateY(${(-pos * H).toFixed(1)}px)` }}>
              {chiffres.map((c) => <div key={c} style={{ height: H, display: "flex", alignItems: "center", justifyContent: "center", fontFamily: GOTHIC, fontSize: 270, lineHeight: 1, color: c === J ? "#F1C66B" : PAPIER }}>{c}</div>)}
            </div>
            <div style={{ position: "absolute", left: 8, right: 8, top: H / 2 - 1, height: 3, background: PAPIER, opacity: 0.28 }} />
          </div>
          <div style={{ fontFamily: GOTHIC, fontSize: mot.length > 5 ? 150 : 196, lineHeight: 1, letterSpacing: "0.02em", color: PAPIER, whiteSpace: "nowrap",
            opacity: imprime, transform: `translateY(${((1 - imprime) * 10).toFixed(1)}px)`, textShadow: `5px 5px 0 ${ROUGE}` }}>{mot}</div>
          </div>
        </div>
        <div style={{ position: "absolute", left: 0, right: 0, top: 812, textAlign: "center", fontFamily: GOTHIC, fontSize: 84, lineHeight: 1, letterSpacing: "0.04em", color: !intemporel && J === 1 && !demain ? ROUGE : NOIR,
          opacity: k(f, 36, 8), transform: `translateY(${((1 - k(f, 36, 8)) * 14).toFixed(1)}px)` }}>{dessous}</div>
      </Plan>
      <Plan duree={duree} profondeur={0.045}>
        <svg width="1080" height="1920" style={{ position: "absolute", left: 0, top: 0, overflow: "visible" }}>
          <Defs />
          <Mannequin x={337} y={1000} s={0.84} entree={-60} tete={tete} sacs={false} reactions={crans.map((c) => c + 3)} />
          <Sacs x={800} y={1050} s={0.84} />
        </svg>
      </Plan>
      <Nuit id="compte" force={0.58} lumieres={[
        { d: cone(470, 610, 180, 40, 1040, 1000), force: 0.95 },
        { d: ovale(540, 1420, 330, 460), force: 0.55 },
      ]} />
      <Halos id="compte" points={[[540, 172, 34, 0.45]]} />
    </AbsoluteFill>
  );
};

// ── Épisode 1, plan 4 : la vitrine en avant-première (silhouettes, puis coups de projecteur) ──
export type ProduitVitrine = { src: string; brand: string; ratio?: number };
const PLACES_AP = [
  { x: 92, y: 610, w: 300, h: 250, socle: false }, { x: 664, y: 610, w: 296, h: 250, socle: false },
  { x: 80, y: 1092, w: 300, h: 256, socle: true }, { x: 676, y: 1092, w: 290, h: 256, socle: true },
];
const AvantPremiere: React.FC<{ produits: ProduitVitrine[]; nbBoutiques: number; duree: number }> = ({ produits, nbBoutiques, duree }) => {
  const f = useCurrentFrame();
  const reveles = [18, 40, 62, 84];
  // il tourne la tête vers chaque produit qui s'allume (haut gauche, haut droite, bas gauche, bas droite), un peu en avance, avec inertie
  const tete = suit(f, reveles.map((t, i) => [t - 5, [-9, -5, 4, 2][i]] as [number, number]), 0, 10);
  const inclinaison = suit(f, reveles.map((t, i) => [t - 3, [-1.2, 0.9, -0.8, 0.7][i]] as [number, number]), 0, 14);
  const vus = produits.slice(0, 4);
  return (
    <AbsoluteFill>
      <Plan duree={duree} profondeur={0.03}>
        <div style={{ position: "absolute", left: 90, top: 228, fontFamily: SCRIPT, fontSize: 132, lineHeight: 1.02, color: ROUGE, textShadow: `6px 5px 0 ${NOIR}`, transform: "rotate(-4deg)",
          clipPath: `inset(-20% ${((1 - k(f, 4, 16)) * 100).toFixed(1)}% -20% 0)` }}>La vitrine</div>
        <div style={{ position: "absolute", left: 330, top: 352, fontFamily: SCRIPT, fontSize: 112, lineHeight: 1.02, color: NOIR, textShadow: `5px 4px 0 ${OCRE}`, transform: "rotate(-4deg)",
          clipPath: `inset(-20% ${((1 - k(f, 14, 16)) * 100).toFixed(1)}% -20% 0)` }}>se prépare…</div>
        <Surtitre x={0} y={528} largeur={1080} align="center" taille={22} texte={`sneakers · mode · accessoires · ${nbBoutiques} boutiques`} opacite={k(f, 28, 10)} />
        <svg width="1080" height="1920" style={{ position: "absolute", left: 0, top: 0, overflow: "visible" }}>
          <Defs />
          {/* projecteurs au plafond */}
          {PLACES_AP.map((p, i) => (
            <g key={`p${i}`} transform={`translate(${p.x + p.w / 2} 596) rotate(${i % 2 ? 8 : -8})`}>
              <rect x="-20" y="-34" width="40" height="34" rx="6" fill={NOIR} /><rect x="-26" y="-4" width="52" height="10" fill={OCRE} stroke={ENCRE} strokeWidth={1.5} />
            </g>
          ))}
          {/* étagères murales (haut) et socles (bas) */}
          {[[72, 412], [652, 980]].map(([a, b], i) => (
            <g key={`e${i}`}><path d={`M${a} 864 L${b} 864 L${b - 8} 884 L${a + 8} 884 Z`} fill={OCRE} stroke={ENCRE} strokeWidth={2.4} filter="url(#trait)" />
              <path d={`M${a + 30} 884 L${a + 44} 920 M${b - 30} 884 L${b - 44} 920`} stroke={ENCRE} strokeWidth={5} /></g>
          ))}
          {[[100, 360], [690, 950]].map(([a, b], i) => (
            <g key={`s${i}`}>
              <rect x={a} y="1352" width={b - a} height="150" fill={CARTON} stroke={ENCRE} strokeWidth={2.6} filter="url(#trait)" />
              <rect x={a} y="1352" width={b - a} height="22" fill={BORDEAUX} filter="url(#encre)" />
              <rect x={b - 40} y="1374" width="40" height="128" fill="url(#trame)" opacity={0.4} />
            </g>
          ))}
          {vus.map((it, i) => {
            const p = PLACES_AP[i];
            const lum = k(f, reveles[i], 7);
            const eclat = f >= reveles[i] ? Math.sin(Math.PI * Math.min(1, (f - reveles[i]) / 14)) : 0; // le projecteur frappe, puis se stabilise
            const cx = p.x + p.w / 2, cy = p.y + p.h;
            return (
              <g key={i}>
                <ellipse cx={cx} cy={cy - p.h * 0.45} rx={p.w * 0.62} ry={p.h * 0.6} fill="#F6DFA0" opacity={(0.16 * lum + 0.14 * eclat).toFixed(3)} style={{ mixBlendMode: "screen" }} />
                <g style={{ filter: `brightness(${(0.05 + 0.95 * lum + 0.14 * eclat).toFixed(3)}) contrast(1.04)` }} transform={`translate(${cx} ${cy}) scale(${(1 + 0.035 * eclat).toFixed(4)}) translate(${-cx} ${-cy})`}>
                  <Colle id={`ap${i}`} src={it.src} x={p.x} y={p.y} w={p.w} h={p.h} rot={0} debut={-40} posee />
                </g>
                <g opacity={0.25 + 0.75 * lum} transform={`translate(${p.x + p.w / 2} ${p.socle ? 1392 : 896})`}>
                  <rect x="-96" y="-4" width="192" height="44" fill={PAPIER} stroke={ENCRE} strokeWidth={2} />
                  <text y="29" textAnchor="middle" fontFamily={GOTHIC} fontSize={it.brand.length > 10 ? 26 : 32} letterSpacing="1" fill={NOIR}>{it.brand.toUpperCase()}</text>
                </g>
              </g>
            );
          })}
        </svg>
      </Plan>
      <Plan duree={duree} profondeur={0.045}>
        <svg width="1080" height="1920" style={{ position: "absolute", left: 0, top: 0, overflow: "visible" }}>
          <Defs />
          <Mannequin x={337} y={930} s={0.9} entree={-60} sacs={false} tete={tete + 0.8 * Math.sin((TAU * f) / 80)} reactions={reveles.map((t) => t + 2)} inclinaison={inclinaison} />
        </svg>
      </Plan>
      <Nuit id="vitrine" force={0.62} lumieres={[
        { d: pave(40, 200, 1000, 370), force: 0.92 },
        ...PLACES_AP.map((p, i) => ({ d: cone(p.x + p.w / 2 - 30, p.x + p.w / 2 + 30, 600, p.x - 40, p.x + p.w + 40, p.y + p.h + (p.socle ? 170 : 70)), force: 0.95 * k(f, reveles[i], 5) })),
        { d: ovale(540, 1330, 170, 420), force: 0.62 * k(f, 98, 12) },
      ]} />
      <Halos id="vitrine" points={PLACES_AP.map((p, i) => [p.x + p.w / 2, 600, 22, 0.5 * k(f, reveles[i], 5)] as [number, number, number, number])} />
    </AbsoluteFill>
  );
};

// ── Épisode 1 ─────────────────────────────────────────────────────
export type Episode1Props = {
  joursAvant: number; produits: ProduitVitrine[]; nbOffres: number; nbBoutiques: number;
  /** date de publication (AAAA-MM-JJ) : si elle est donnée, elle décide du compteur et du calendrier (1er janvier → 5 jours … 5 janvier → demain ; hors période → version intemporelle) */
  datePublication?: string;
  /** le 5 janvier : « Plus que 1 jour / c'est demain ! » (compteur) ou « C'est / demain ! » (demain) */
  veille?: "compteur" | "demain";
};
/** Jours restants avant l'ouverture des soldes (mercredi 6 janvier 2027, 8 h) ; 0 = hors du 1er–5 janvier → version intemporelle. */
export const joursAvantSoldes = (date: string) => {
  const j = Math.round((Date.UTC(2027, 0, 6) - Date.parse(`${date}T00:00:00Z`)) / 86400000);
  return j >= 1 && j <= 5 ? j : 0;
};
export const E1 = { nuit: 100, calendrier: 100, compte: 75, vitrine: 145, fin: 210 };
/** Raccord avec l'épisode 2 (rendu et validé le 28/12 avec une fin de 170 images) : temps de campagne et état de la devanture à la jonction. */
const T_RACCORD = 590;
const L_RACCORD = 169;
export const E1_FRAMES = E1.nuit + E1.calendrier + E1.compte + E1.vitrine + E1.fin;
const V1 = 0.6; // la nuit, les rayons tournent plus lentement
const B1 = { calendrier: E1.nuit, compte: E1.nuit + E1.calendrier, vitrine: E1.nuit + E1.calendrier + E1.compte, fin: E1.nuit + E1.calendrier + E1.compte + E1.vitrine };
/** Temps de campagne (caméra, rayons) : pendant la fin, il passe un peu plus lentement pour arriver exactement au temps du raccord à la dernière image. */
const tempsE1 = (f: number) => f <= B1.fin ? f : B1.fin + (f - B1.fin) * (T_RACCORD - 1 - B1.fin) / (E1.fin - 1);
/** Plan de fin : les mouvements lents (balancement de la pancarte) sont étirés de la même façon, pour finir dans l'état exact du raccord. */
const lent = (l: number) => l <= 130 ? l : 130 + (l - 130) * (L_RACCORD - 130) / (E1.fin - 1 - 130);

/** Dernier plan de l'épisode 1 = premier plan de l'épisode 2 (raccord exact). */
export const FIN_TINTE = 158; // image du plan de fin (épisode 1) où la clochette tinte : la signature, après la dernière phrase
export const APPEL = 69; // image du plan de fin où la voix dit « Activez votre alerte soldes »
const etatFinE1 = (l: number, angle: number): EtatDevanture => ({
  z: interpolate(l, [0, 24], [2.4, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.inOut(Easing.cubic) }),
  rideau: interpolate(l, [10, 34], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.bezier(0.55, 0, 0.85, 0.4) }),
  angle, courant: 1, cascade: 1, or: 1, ecrit: 1, points: 3,
  pancarte: spring({ frame: l - 36, fps: 30, config: { damping: 14, mass: 0.9, stiffness: 120 } }),
  face: 0,
  balance: l > 46 ? amorti((lent(l) - 46) / 30, 4, 1.3, 0.5) : 0,
  bandeau: k(l, 50, 7, Easing.out(Easing.cubic)),
  cloche: -1,
  // la clochette tinte une fois sur la signature finale ; immobile avant la dernière image (raccord exact)
  tinte: l >= FIN_TINTE ? l - FIN_TINTE : -1, forceTinte: 0.45 * (1 - k(l, FIN_TINTE + 12, 22, Easing.inOut(Easing.sin))),
  // l'appel à l'action se signale quand la voix le prononce (petite impulsion du bandeau, la flèche « lien en bio » sautille), puis se repose
  appel: l >= APPEL ? Math.sin(Math.PI * Math.min(1, (l - APPEL) / 16)) : 0,
  fleche: l >= APPEL + 6 && l < APPEL + 46 ? Math.abs(Math.sin((Math.PI * (l - APPEL - 6)) / 10)) * (1 - (l - APPEL - 6) / 40) : 0,
  nuit: 0.64 * k(l, 0, 24), lumiere: 1,
});

export const Episode1: React.FC<Episode1Props> = ({ joursAvant: joursDonnes, produits, nbBoutiques, datePublication, veille = "compteur" }) => {
  const joursAvant = datePublication ? joursAvantSoldes(datePublication) : joursDonnes;
  const f = useCurrentFrame();
  const angle = angleRayons(tempsE1(f), V1);
  // plan 1 : nuit, l'enseigne hésite (panne), s'allume, puis la lumière tombe sur l'affiche
  const l1 = f;
  const panne = [[4, 6], [9, 10], [13, 15]].some(([a, b]) => l1 >= a && l1 <= b) || l1 >= 18;
  const ouverture: EtatDevanture = {
    z: 1 + 0.03 * k(l1, 0, E1.nuit, Easing.inOut(Easing.sin)), rideau: 1, angle, courant: panne ? 1 : 0, cascade: k(l1, 18, 20, Easing.linear), or: k(l1, 21, 15),
    ecrit: k(l1, 36, 30, Easing.bezier(0.45, 0.05, 0.35, 1)), points: l1 >= 78 ? 3 : l1 >= 73 ? 2 : l1 >= 68 ? 1 : 0,
    pancarte: 0, face: 0, balance: 0, bandeau: 0, cloche: -1, nuit: 0.70, lumiere: panne ? k(l1, 18, 18) : 0,
  };
  return (
    <AbsoluteFill style={{ background: PAPIER }}>
     <Camera t={tempsE1(f)}>
      <Fond angle={angle} />
      <Sequence from={0} durationInFrames={E1.nuit}><Devanture e={ouverture} /></Sequence>
      <Sequence from={B1.calendrier} durationInFrames={E1.calendrier}><Calendrier joursAvant={joursAvant} duree={E1.calendrier} /></Sequence>
      <Sequence from={B1.compte} durationInFrames={E1.compte}><CompteARebours joursAvant={joursAvant} duree={E1.compte} veille={veille} /></Sequence>
      <Sequence from={B1.vitrine} durationInFrames={E1.vitrine + 40}>
        <Profondeur echelle={interpolate(f, [B1.fin, B1.fin + 24], [1, 0.9], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.inOut(Easing.cubic) })}>
          <AvantPremiere produits={produits} nbBoutiques={nbBoutiques} duree={E1.vitrine + 40} />
        </Profondeur>
      </Sequence>
      <Sequence from={B1.fin} durationInFrames={E1.fin}><FinE1 debut={B1.fin} /></Sequence>
      <Fondu B={B1.calendrier} />
      <Iris B={B1.compte} de={[340, 790]} vers={[540, 585]} />
      <Fondu B={B1.vitrine} />
     </Camera>
    </AbsoluteFill>
  );
};
const FinE1: React.FC<{ debut: number }> = ({ debut }) => {
  const l = useCurrentFrame();
  return <Devanture e={etatFinE1(l, angleRayons(tempsE1(debut + l), V1))} />;
};

// ── Épisode 2, plan 2 : « C'EST PARTI ! » et l'offre vedette avant 2 s ──
const CestParti: React.FC<{ deal: SoldesDeal; duree: number; produit?: number; prix?: number; battements?: number[]; titre0?: number }> = ({ deal, duree, produit = 34, prix = 48, battements = [], titre0 = 24 }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  // titre du lancement (brief du 30/12) : « C'EST PARTI / pour les / SOLDES ! », mot à mot, très vite (le produit et son prix suivent avant 2 s)
  const t0 = titre0;
  const mot = (t: number) => spring({ frame: f - t, fps, config: { damping: 10, mass: 0.5, stiffness: 240 } });
  const pop = (v: number, rot = -10): React.CSSProperties => ({ display: "inline-block", whiteSpace: "pre", opacity: Math.min(1, v * 3), transform: `scale(${(2.1 - 1.1 * v).toFixed(4)}) rotate(${((1 - v) * rot).toFixed(2)}deg)` });
  const ombre = `6px 5px 0 ${NOIR}`;
  const ecritPour = k(f, t0 + 6, 7, Easing.bezier(0.45, 0.05, 0.35, 1));
  const titre = (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-start" }}>
      <div style={{ fontFamily: PRIX, fontSize: 98, lineHeight: 1.06, color: ROUGE, textShadow: ombre }}>
        <span style={pop(mot(t0))}>C'EST </span><span style={pop(mot(t0 + 3))}>PARTI</span>
      </div>
      <div style={{ fontFamily: SCRIPT, fontSize: 112, lineHeight: 0.92, color: NOIR, marginLeft: 120, marginTop: -4, clipPath: `inset(-30% ${((1 - ecritPour) * 100).toFixed(1)}% -30% 0)` }}>pour les</div>
      <div style={{ fontFamily: PRIX, fontSize: 150, lineHeight: 1.0, color: ROUGE, textShadow: `7px 6px 0 ${NOIR}`, marginLeft: 30 }}>
        <span style={pop(mot(t0 + 10), -14)}>SOLDES</span><span style={pop(mot(t0 + 14), 20)}> !</span>
      </div>
    </div>
  );
  const ratio = deal.ratio ?? 0.5;
  const cadre = ratio >= 0.9 ? { x: 150, y: 590, w: 480, h: 450, rot: -4 } : { x: 60, y: 640, w: 680, h: 360, rot: -5 };
  const remise = `−${Math.round((1 - deal.salePrice / deal.originalPrice) * 100)} %`;
  const bloc = k(f, produit + 10, 8);
  const tombe = spring({ frame: f - prix, fps, config: { damping: 11, mass: 0.55, stiffness: 190 } });
  const crayon = k(f, Math.max(produit + 12, prix + 1), 7, Easing.inOut(Easing.quad));
  const nom = [deal.brand, deal.nom].filter(Boolean).join(" ");
  const etoile = (x: number, y: number, r: number, t: number) => {
    const s = spring({ frame: f - t, fps, config: { damping: 9, mass: 0.4, stiffness: 200 } });
    const pts = Array.from({ length: 16 }, (_, i) => { const a = (i * Math.PI) / 8; const rr = i % 2 ? r * 0.45 : r; return `${(x + rr * Math.cos(a)).toFixed(1)},${(y + rr * Math.sin(a)).toFixed(1)}`; }).join(" ");
    return <polygon points={pts} fill={OCRE} stroke={ENCRE} strokeWidth={2.4} transform={`rotate(${(f * 1.5).toFixed(1)} ${x} ${y}) translate(${x} ${y}) scale(${s.toFixed(4)}) translate(${-x} ${-y})`} filter="url(#trait)" />;
  };
  return (
    <AbsoluteFill>
      <Plan duree={duree} profondeur={0.015}>
        {/* 30/12 : titre descendu et un peu réduit pour rester sous les onglets de TikTok et l'en-tête des Reels (zone sûre à partir de y 230) */}
        <svg width="1080" height="1920" style={{ position: "absolute", left: 0, top: 0, overflow: "visible" }}><Defs />{etoile(930, 362, 52, 48)}{etoile(150, 618, 32, 52)}</svg>
        <div style={{ position: "absolute", left: 80, top: 300, transform: "rotate(-5deg) scale(0.92)", transformOrigin: "0 0" }}>{titre}</div>
        {/* bloc prix aéré : le prix d'abord, puis l'offre, le produit, l'ancien prix et la boutique */}
        <div style={{ position: "absolute", left: 84, top: 1066, display: "flex", alignItems: "center", gap: 30, opacity: bloc, transform: `translateY(${((1 - bloc) * 14).toFixed(1)}px)` }}>
          <Prix valeur={deal.salePrice} taille={128} apparition={tombe} />
          <div style={{ display: "flex", flexDirection: "column", gap: 11, fontFamily: JOST, color: NOIR }}>
            <span style={{ fontWeight: 700, fontSize: 25, letterSpacing: "0.15em", textTransform: "uppercase", color: ROUGE }}>★ Offre vedette</span>
            {nom ? <span style={{ fontFamily: ITALIQUE, fontStyle: "italic", fontWeight: 500, fontSize: 41, lineHeight: 1.05, whiteSpace: "nowrap" }}>{nom}</span> : null}
            <span style={{ position: "relative", display: "inline-block", alignSelf: "flex-start", fontWeight: 500, fontSize: 54, lineHeight: 1, opacity: 0.82, whiteSpace: "nowrap" }}>
              {euros(deal.originalPrice)} €
              <svg viewBox="0 0 100 20" preserveAspectRatio="none" style={{ position: "absolute", left: "-5%", top: "22%", width: "110%", height: "56%", overflow: "visible" }}>
                <path d="M0 13 C30 10 65 8 100 5 M2 17 C35 14 68 12 98 9" pathLength={1} stroke={ROUGE} strokeWidth={5} vectorEffect="non-scaling-stroke" fill="none" strokeLinecap="round"
                  strokeDasharray="1" strokeDashoffset={(1 - crayon).toFixed(3)} style={{ mixBlendMode: "multiply" }} />
              </svg>
            </span>
            <span style={{ fontWeight: 700, fontSize: 31, letterSpacing: "0.07em", textTransform: "uppercase", color: BORDEAUX }}>chez {deal.merchant}</span>
          </div>
        </div>
      </Plan>
      <Plan duree={duree} profondeur={0.025}>
        <svg width="1080" height="1920" style={{ position: "absolute", left: 0, top: 0, overflow: "visible" }}>
          <Defs />
          {/* il sursaute quand la boutique ouvre, regarde l'offre, se penche quand le prix tombe, puis suit la musique */}
          <Mannequin x={770} y={1140} s={0.74} entree={-60} sacs={false} reactions={[22, prix + 2]} sauts={[23]} penchees={[prix + 6]} hochements={battements}
            tete={-3 + amorti((f - 22) / 30, -4, 0.6, 0.4) - 5 * k(f, produit - 4, 12) + 2 * k(f, produit + 8, 10) + 3.5 * k(f, prix - 2, 6) - 3.5 * k(f, prix + 34, 12) - 4 * k(f, duree - 12, 8)} />
          <ProduitEntrant type="zoom" id="vedette" src={deal.imageUrl} cadre={cadre} debut={produit} />
          <EtiquetteAttachee deal={deal} {...cadre} texte={remise} debut={prix + 3} />
        </svg>
      </Plan>
    </AbsoluteFill>
  );
};

// ── Épisode 2 : transitions franches entre les offres ──
const Balayage: React.FC<{ B: number; sens?: 1 | -1 }> = ({ B, sens = 1 }) => {
  const f = useCurrentFrame();
  const d = 8;
  if (f < B - d || f > B + d) return null;
  const t = (f - (B - d)) / (2 * d);
  const X = 540 + sens * interpolate(t, [0, 1], [1900, -1900], { easing: Easing.inOut(Easing.cubic) });
  const lg = 120;
  return (
    <svg width="1080" height="1920" style={{ position: "absolute", left: 0, top: 0 }}>
      <Defs />
      <g transform={`translate(${X.toFixed(1)} 0) skewX(${sens * -9})`}>
        <rect x="-950" y="-40" width="1900" height="2000" fill="url(#papierfond)" />
        {Array.from({ length: 16 }, (_, i) => (i % 2 === 0 ? <rect key={i} x={-950 + i * lg} y="-40" width={lg} height="2000" fill={ROUGE} filter="url(#encre)" style={{ mixBlendMode: "multiply" }} /> : null))}
        {[-1, 1].map((c) => [0, 1, 2, 3, 4].map((i) => <path key={`${c}${i}`} d={`M${c * (980 + i * 12)} ${300 + i * 330} l${c * (140 + 40 * (i % 2))} 0`} stroke={ENCRE} strokeWidth={6} strokeLinecap="round" />))}
      </g>
    </svg>
  );
};

const Dechirure: React.FC<{ B: number }> = ({ B }) => {
  const f = useCurrentFrame();
  const d = 9;
  if (f < B - d || f > B + d) return null;
  const t = (f - (B - d)) / (2 * d);
  const Y = interpolate(t, [0, 1], [2100, -2300], { easing: Easing.inOut(Easing.cubic) });
  const bord = (y: number, s: number) => Array.from({ length: 28 }, (_, i) => `L${(i * 1100) / 27 - 10} ${y + s * (((i * 37) % 11) * 4 + (i % 2) * 16)}`).join(" ");
  return (
    <svg width="1080" height="1920" style={{ position: "absolute", left: 0, top: 0 }}>
      <Defs />
      <g transform={`translate(0 ${Y.toFixed(1)}) rotate(-3 540 1100)`}>
        <path d={`M-10 0 ${bord(0, -1)} L1100 2300 ${bord(2300, 1).split(" L").reverse().join(" L")} Z`} fill="url(#papierfond)" stroke={ENCRE} strokeWidth={3} />
        <rect x="-10" y="0" width="1110" height="2300" fill="url(#trame)" opacity={0.12} />
        <text x="540" y="1250" textAnchor="middle" fontFamily={SCRIPT} fontSize="330" fill={ROUGE} filter="url(#encre)" transform="rotate(-8 540 1150)">Soldes !</text>
      </g>
    </svg>
  );
};

/** Store court entre deux offres (celui de la première vidéo, sans plaque). */
const StoreCourt: React.FC<{ B: number }> = ({ B }) => {
  const f = useCurrentFrame();
  let bas = -80;
  if (f >= B - 6 && f < B - 1) bas = interpolate(f, [B - 6, B - 1], [-80, 2000], { easing: Easing.bezier(0.55, 0, 0.85, 0.4) });
  else if (f >= B - 1 && f < B + 1) bas = 2000;
  else if (f >= B + 1 && f < B + 9) bas = interpolate(f, [B + 1, B + 9], [2000, -80], { easing: Easing.inOut(Easing.cubic) });
  return bas > -70 ? <Store bas={bas} plaque={false} /> : null;
};

// ── Épisode 2 ─────────────────────────────────────────────────────
export type TimingE2 = { vedette: number; produitVedette: number; prixVedette: number; offres: Array<{ frames: number; prix: number }>; vitrine?: number; fin?: number };
export type Episode2Props = {
  accroche: SoldesDeal; deals: SoldesDeal[]; montage: Array<{ src: string; brand: string; categorie?: string; ratio?: number; remise?: number; verifie?: boolean }>;
  nbOffres: number; nbBoutiques: number; remiseMax?: number;
  /** durées calées sur la voix (sinon les durées du storyboard) */
  timing?: TimingE2;
  /** intensité de la musique image par image (0 → 1), depuis son départ ; temps forts (images, depuis le début de l'épisode) */
  intensite?: number[]; debutMusique?: number; battements?: number[];
  /** version publicitaire (brief du 30/12) : ouverture « Les soldes sont ouverts ! », promesse dans la vitrine, fin sans « lien en bio » */
  pub?: boolean; promesseVitrine?: number; sousTitreVitrine?: string;
  /** compteur arrondi à un seuil durable (« plus de 14 000 promos ») au lieu du nombre exact du jour */
  plusDe?: boolean;
  /** 02/01 (correction de la pub) : une offre retirée au montage. À partir de l'image « a », caméra et rayons reprennent là où ils étaient
   *  « d » images plus loin dans la version validée, pour raccorder image par image avec elle (le saut tombe au milieu d'une transition plein écran). */
  saut?: { a: number; d: number };
  /** transitions imposées entre les offres (sinon l'ordre habituel) */
  typesTransitions?: string[];
};
export const E2 = { ouverture: 40, vedette: 135, offre: 96, vitrine: 120, fin: 140 };
/** Offre vedette + 4 offres (choix de Goldy du 27/12 : l'épisode 2 reste sous 30 s avec la voix). */
export const TIMING_E2: TimingE2 = { vedette: E2.vedette, produitVedette: 46, prixVedette: 86, offres: Array.from({ length: 4 }, () => ({ frames: E2.offre, prix: 30 })) };
export const dureeE2 = (t: TimingE2 = TIMING_E2) => t.vedette + t.offres.reduce((s, o) => s + o.frames, 0) + (t.vitrine ?? E2.vitrine) + (t.fin ?? E2.fin);
export const E2_FRAMES = dureeE2();
const ANGLE_RACCORD = angleRayons(T_RACCORD - 1, V1);
/** Rayons de l'épisode 2 : poussée à l'ouverture, puis vitesse qui suit (avec douceur) l'intensité de la musique. */
const anglesE2 = (n: number, intensite?: number[], debut = 16) => {
  const a: number[] = []; let acc = ANGLE_RACCORD, lisse = 0;
  for (let f = 0; f < n; f++) {
    const i = intensite && f >= debut ? intensite[Math.min(intensite.length - 1, f - debut)] ?? 0 : 0;
    lisse += (i - lisse) * 0.08;
    a.push(acc + 30 * k(f, 16, 45, Easing.out(Easing.cubic)));
    acc += (0.85 + (intensite ? 0.9 * lisse : 0.55)) * (360 / 22) / 240;
  }
  return a;
};
const VARIANTES: Array<{ entree: EntreeProduit; pose: Pose | null; sacs?: Pose; tete?: number; reaction?: Reaction; suitMusique?: boolean }> = [
  { entree: "portant", pose: { x: 690, y: 1080, s: 0.9 }, reaction: "saut", suitMusique: true },
  { entree: "chute", pose: null, sacs: { x: 760, y: 1000, s: 1.05 } },
  { entree: "bascule", pose: { x: 750, y: 1150, s: 0.8 }, tete: -4, reaction: "hoche" }, // 30/12 : 40 px plus à gauche, il n'est plus coupé au bord droit
  { entree: "zoom", pose: { x: 690, y: 1080, s: 0.9 }, tete: 3, reaction: "surprise", suitMusique: true },
  { entree: "colle", pose: null, sacs: { x: 760, y: 1000, s: 1.05 }, reaction: "penche" },
];

export const Episode2: React.FC<Episode2Props> = ({ accroche, deals, montage, nbOffres, nbBoutiques, remiseMax, timing = TIMING_E2, intensite, debutMusique = 16, battements = [], pub, promesseVitrine, sousTitreVitrine, plusDe, saut, typesTransitions }) => {
  const f = useCurrentFrame();
  const total = dureeE2(timing);
  const fe = saut && f >= saut.a ? f + saut.d : f; // image de la version validée (caméra, rayons)
  const angles = useMemo(() => anglesE2(total + 2 + (saut?.d ?? 0), intensite, debutMusique), [total, intensite, debutMusique, saut?.d]);
  const angle = angles[Math.min(angles.length - 1, fe)];
  const o0 = timing.vedette;
  const debuts = timing.offres.reduce((acc, o, i) => [...acc, acc[i] + o.frames], [o0]);
  const debutOffre = (i: number) => debuts[i];
  const bVitrine = debutOffre(timing.offres.length), bFin = bVitrine + (timing.vitrine ?? E2.vitrine);
  const temps = (de: number, a: number) => battements.filter((b) => b >= de && b < a).map((b) => b - de);
  // plan 1 : le dernier plan de l'épisode 1, la clochette sonne, la pancarte se retourne, le store remonte d'un coup
  const fin1 = etatFinE1(E1.fin - 1, ANGLE_RACCORD);
  // version publicitaire : ouverture resserrée (le store remonte dès 0,3 s), l'affiche dit « Les soldes sont ouverts ! » dès la première image
  const P = pub ? { cloche: 1, store: [9, 16], nuit: [6, 12], zoom: [14, 28], fin: 30 } : { cloche: 2, store: [16, 24], nuit: [14, 20], zoom: [22, 38], fin: E2.ouverture };
  const ouverture: EtatDevanture = {
    ...fin1, angle, tinte: -1,
    cloche: f >= P.cloche ? f - P.cloche : -1,
    face: pub ? 1 : k(f, 3, 8, Easing.inOut(Easing.quad)),
    balance: fin1.balance + (f > P.cloche + 1 ? amorti((f - P.cloche - 1) / 30, 4, 0.9, 0.5) : 0),
    pancarteSuit: true,
    ...(pub ? { ouverts: true, bandeau: 0, appel: 0, fleche: 0, points: 0, pancarte: 1, promesse: 0 } : {}),
    cascade: f < 12 ? 1 : k(f, 13, 9, Easing.linear), chenillard: f > 24,
    rideau: interpolate(f, P.store, [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.in(Easing.cubic) }),
    z: interpolate(f, P.zoom, [1, 2.5], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.in(Easing.cubic) }),
    nuit: interpolate(f, P.nuit, [fin1.nuit, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }),
  };
  const types = typesTransitions ?? ["balayage", "store", "dechirure", "balayage-inverse", "store"];
  const transitions = [
    ...timing.offres.map((_, i) => {
      const B = debutOffre(i), t = types[i % types.length];
      return t === "store" ? <StoreCourt key={`t${i}`} B={B} /> : t === "dechirure" ? <Dechirure key={`t${i}`} B={B} /> : <Balayage key={`t${i}`} B={B} sens={t === "balayage" ? 1 : -1} />;
    }),
    <StoreCourt key="tv" B={bVitrine} />, <Balayage key="tf" B={bFin} sens={1} />,
  ];
  return (
    <AbsoluteFill style={{ background: PAPIER }}>
     <Camera t={T_RACCORD + fe}>
      <Fond angle={angle} />
      <Sequence from={0} durationInFrames={timing.vedette}>
        <Profondeur echelle={interpolate(f, pub ? [14, 32] : [20, 42], [0.86, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.inOut(Easing.cubic) })}>
          <CestParti deal={accroche} duree={timing.vedette} produit={timing.produitVedette} prix={timing.prixVedette} battements={temps(0, timing.vedette)} titre0={pub ? 22 : 34} />
        </Profondeur>
      </Sequence>
      {deals.slice(0, timing.offres.length).map((d, i) => (
        <Sequence key={i} from={debutOffre(i)} durationInFrames={timing.offres[i].frames}>
          <Offre mode="pendant" deal={d} index={i} total={Math.min(timing.offres.length, deals.length)} prix={timing.offres[i].prix} duree={timing.offres[i].frames}
            battements={VARIANTES[d.variante ?? i].suitMusique ? temps(debutOffre(i), debutOffre(i) + timing.offres[i].frames) : []} {...VARIANTES[d.variante ?? i]} pub={pub} />
        </Sequence>
      ))}
      <Sequence from={bVitrine} durationInFrames={timing.vitrine ?? E2.vitrine}><Vitrine mode="pendant" items={montage} nbOffres={nbOffres} nbBoutiques={nbBoutiques} remiseMax={remiseMax} duree={timing.vitrine ?? E2.vitrine} promesse={promesseVitrine} sousTitre={sousTitreVitrine} plusDe={plusDe} /></Sequence>
      <Sequence from={bFin} durationInFrames={timing.fin ?? E2.fin}><Fin mode="pendant" duree={timing.fin ?? E2.fin} pub={pub} /></Sequence>
      {f < P.fin ? <AbsoluteFill style={{ transform: `translateY(${(f >= P.zoom[0] && f < P.zoom[1] ? 5 * Math.sin((Math.PI * (f - P.zoom[0])) / 8) : 0).toFixed(2)}px)` }}><Devanture e={ouverture} /></AbsoluteFill> : null}
      {transitions}
     </Camera>
    </AbsoluteFill>
  );
};

/** Planche « raccord » : le dernier plan de l'épisode 1 seul (contrôle du raccord avec l'épisode 2). */
export const DernierPlanE1: React.FC = () => (
  <AbsoluteFill style={{ background: PAPIER }}><Camera t={T_RACCORD - 1}><Fond angle={ANGLE_RACCORD} /><Devanture e={etatFinE1(E1.fin - 1, ANGLE_RACCORD)} /></Camera></AbsoluteFill>
);

// Décor partagé avec les scènes de présentation (épisode 1, version « présentation »)
export { Camera, Profondeur, Nuit, Halos, Lampe, cone, ovale, angleRayons, Enseigne, Clochette, Calendrier, CompteARebours, Devanture, Fondu, Iris, etatFinE1, T_RACCORD, V1 };
export type { EtatDevanture };
