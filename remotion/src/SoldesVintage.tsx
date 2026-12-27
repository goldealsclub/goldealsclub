/**
 * Vidéo des soldes « American vintage » (direction validée par Goldy le 27/12/2026, storyboard de la planche
 * « Soldes American Vintage »). Même scénario et même voix que SoldesVoix, habillé comme une affiche des années 50
 * qui prend vie : chaque élément est un calque animé à part.
 *
 * Calques, du fond vers l'avant : papier vieilli → rayons du soleil (rotation continue + pulsation) → étoiles →
 * décor → mannequin de la vitrine 1955 (socle tournant : arrivée, balancement, tour complet aux temps forts) → produit
 * (vraie photo, entrée en perspective) + étiquette (pendule amorti) → textes et prix.
 * Transition signature : volet en rayons (balayage d'horloge) entre deux scènes.
 *
 * Mouvements amortis, sans tremblement (retour de Goldy : « la vidéo saute »). 1080 × 1920, 30 i/s.
 */
import React from "react";
import { AbsoluteFill, Easing, Img, Sequence, cancelRender, continueRender, delayRender, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import "./lib/styles"; // polices du projet (Inter, Sora, Playfair…)
import type { SoldesDeal, SoldesScene } from "./SoldesVoix";

if (typeof document !== "undefined" && typeof FontFace !== "undefined") {
  const polices: Array<[string, string, string, string]> = [
    ["Alfa Slab One", "alfa-slab-one-latin-400-normal.woff2", "400", "normal"],
    ["Yellowtail", "yellowtail-latin-400-normal.woff2", "400", "normal"],
    ["Playfair Display", "playfair-display-latin-500-italic.woff2", "500", "italic"],
  ];
  const handle = delayRender("polices rétro");
  Promise.all(polices.map(([f, file, weight, style]) =>
    new FontFace(f, `url(${staticFile(`fonts/${file}`)}) format("woff2")`, { weight, style }).load().then((face) => document.fonts.add(face))))
    .then(() => continueRender(handle))
    .catch((err) => cancelRender(err));
}

const CREME = "#F3E8D3", PAPIER = "#F7F1E4", NOIR = "#17130F", INK = "#2a241f", OR = "#C49A4A", OR_CLAIR = "#F2C45A";
const ROUGE = "#B5231C", ROUGE_SOMBRE = "#8f1b15", BORDEAUX = "#6D1A24", ORANGE = "#E08A3C", TURQ = "#3E8C88", TAUPE = "#484442", PEAU = "#F0D9C0";
const SLAB = "Alfa Slab One", SCRIPT = "Yellowtail", SERIF = "Playfair Display", SANS = "Sora";

export const TRANSITION = 12; // images du volet en rayons
export type SoldesVintageProps = {
  mode: "avant" | "pendant";
  deals: SoldesDeal[];
  hero: number;
  montage: Array<{ src: string; brand: string }>;
  nbBoutiques: number;
  nbOffres: number;
  scenes: SoldesScene[];
};
export const soldesVintageFrames = (scenes: SoldesScene[]) => scenes.reduce((s, x) => s + x.frames, 0) || 300;

const ease = Easing.bezier(0.22, 1, 0.36, 1);
const p = (f: number, a: number, d: number) => interpolate(f, [a, a + d], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: ease });
const fichier = (src: string) => (src.startsWith("data:") || src.startsWith("http") ? src : staticFile(src));
const euros = (v: number) => {
  const s = (Math.round(v * 100) / 100).toFixed(2).replace(".", ",");
  return `${s.endsWith(",00") ? s.slice(0, -3) : s}\u00a0€`;
};
const TAU = Math.PI * 2;

// ── Calques de fond (communs à toute la vidéo : ils ne s'arrêtent jamais) ──
const Rayons: React.FC<{ cx: number; cy: number; decalage?: number }> = ({ cx, cy, decalage = 0 }) => {
  const f = useCurrentFrame() + decalage; // image absolue : le soleil ne saute jamais d'une scène à l'autre
  const angle = f * (20 / 240); // un rayon (20°) toutes les 8 s : boucle parfaite
  const pulse = 0.25 + 0.05 * Math.sin((TAU * f) / 72);
  const d = Array.from({ length: 18 }, (_, i) => {
    const a0 = (i * 20 * Math.PI) / 180, a1 = a0 + Math.PI / 18, R = 2600;
    return `M0 0 L${(R * Math.cos(a0)).toFixed(0)} ${(R * Math.sin(a0)).toFixed(0)} L${(R * Math.cos(a1)).toFixed(0)} ${(R * Math.sin(a1)).toFixed(0)} Z`;
  }).join(" ");
  return (
    <svg width="1080" height="1920" style={{ position: "absolute", inset: 0 }} aria-hidden="true">
      <defs>
        <radialGradient id="lueur" cx={cx / 1080} cy={cy / 1920} r="0.75"><stop offset="0%" stopColor="#FFF3D6" stopOpacity="0.9" /><stop offset="100%" stopColor="#FFF3D6" stopOpacity="0" /></radialGradient>
      </defs>
      <g transform={`translate(${cx} ${cy}) rotate(${angle.toFixed(3)})`}><path d={d} fill={ORANGE} fillOpacity={pulse} /></g>
      <rect width="1080" height="1920" fill="url(#lueur)" opacity={0.55 + 0.1 * Math.sin((TAU * f) / 72)} />
    </svg>
  );
};

const Papier: React.FC = () => (
  <svg width="1080" height="1920" style={{ position: "absolute", inset: 0 }} aria-hidden="true">
    <defs>
      <filter id="grain"><feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" seed="7" /><feColorMatrix values="0 0 0 0 0.35  0 0 0 0 0.25  0 0 0 0 0.15  0 0 0 0.09 0" /></filter>
      <radialGradient id="vieilli" cx="50%" cy="45%" r="75%"><stop offset="62%" stopColor={BORDEAUX} stopOpacity="0" /><stop offset="100%" stopColor={BORDEAUX} stopOpacity="0.28" /></radialGradient>
    </defs>
    <rect width="1080" height="1920" filter="url(#grain)" />
    <rect width="1080" height="1920" fill="url(#vieilli)" />
  </svg>
);

/** Étoile vintage à 4 branches qui scintille de temps en temps (périodique : bannière en boucle possible). */
const Etoile: React.FC<{ x: number; y: number; r: number; periode: number; decalage: number }> = ({ x, y, r, periode, decalage }) => {
  const f = useCurrentFrame();
  const t = ((f + decalage) % periode) / periode;
  const k = t < 0.18 ? Math.sin((t / 0.18) * Math.PI) : 0;
  if (k <= 0.001) return null;
  return (
    <svg width="1080" height="1920" style={{ position: "absolute", inset: 0 }} aria-hidden="true">
      <g transform={`translate(${x} ${y}) scale(${k}) rotate(${t * 90})`}>
        <path d={`M0 ${-r} L${r * 0.22} ${-r * 0.22} L${r} 0 L${r * 0.22} ${r * 0.22} L0 ${r} L${-r * 0.22} ${r * 0.22} L${-r} 0 L${-r * 0.22} ${-r * 0.22} Z`} fill={OR_CLAIR} />
      </g>
    </svg>
  );
};

// ── Le mannequin de la vitrine 1955 (sans visage) ──────────────────
// Monté sur un socle tournant : arrive en glissant, se balance à l'arrêt, oscille doucement
// et fait un tour complet sur lui-même aux temps forts. La rotation est simulée en 2,5D :
// silhouette compressée, détails avant/arrière qui glissent, manches et visière projetées.
type Tenue = "varsity" | "doudoune" | "hoodie";
type MannequinProps = { id: string; x: number; y: number; s: number; entree?: number; tours?: number[]; tenue?: Tenue; sacs?: boolean; etiquette?: string };
const FORME = "#E8DAC4";
const borne = (v: number) => Math.max(0, Math.min(1, v));
const TOUR = Easing.inOut(Easing.cubic);

const TENUES: Record<Tenue, { corps: string; fonce: string; manche: string; poignet: string; casquette: string }> = {
  varsity: { corps: BORDEAUX, fonce: "#4f1119", manche: CREME, poignet: BORDEAUX, casquette: NOIR },
  doudoune: { corps: NOIR, fonce: "#000", manche: NOIR, poignet: TAUPE, casquette: BORDEAUX },
  hoodie: { corps: ROUGE, fonce: ROUGE_SOMBRE, manche: ROUGE, poignet: ROUGE_SOMBRE, casquette: NOIR },
};

const Mannequin: React.FC<MannequinProps> = ({ id, x, y, s, entree = 0, tours = [], tenue = "varsity", sacs = false, etiquette }) => {
  const f = useCurrentFrame();
  const T = TENUES[tenue];
  const arrivee = p(f, entree, 22);
  const glisse = (1 - arrivee) * 760;
  const t = Math.max(0, f - entree - 22) / 30;
  const bascule = (f < entree + 22 ? 5 * (1 - arrivee) : -6 * Math.exp(-t / 0.4) * Math.sin((TAU * t) / 0.6)) + 0.6 * Math.sin((TAU * f) / 150);
  const th = 0.22 * Math.sin((TAU * f) / 170) + tours.reduce((acc, a) => acc + interpolate(f, [a, a + 30], [0, TAU], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: TOUR }), 0);
  const c = Math.cos(th), sn = Math.sin(th);
  const W = Math.sqrt(c * c + 0.3 * sn * sn);
  const fx = Math.max(Math.abs(c), 0.02);
  const avant = borne(c * 2.5), arriere = borne(-c * 2.5);
  const R = 26;
  const detail = (sens: 1 | -1) => `translate(${(100 + sens * R * sn).toFixed(2)} 0) scale(${fx.toFixed(3)} 1) translate(-100 0)`;
  // manches : x' = d·cos θ, profondeur z' = −d·sin θ
  const manche = (d: number) => `translate(${(d * c - d).toFixed(2)} 0)`;
  const gaucheDevant = sn > 0;
  // visière de casquette projetée (vue légèrement plongeante)
  const pts: [number, number][] = [[19, 12]];
  for (let i = 0; i <= 8; i++) { const a = (i / 8) * Math.PI; pts.push([19 * Math.cos(a), 12 + 22 * Math.sin(a)]); }
  pts.push([-19, 12]);
  const visiere = "M" + pts.map(([vx, vz]) => `${(100 + vx * c + vz * sn).toFixed(1)} ${(36 + 0.28 * (-vx * sn + vz * c)).toFixed(1)}`).join(" L") + " Z";
  const visiereDevant = c > 0;
  const balancier = 10 * Math.sin((TAU * f) / 56) + (f < entree + 40 ? 14 * (1 - p(f, entree + 18, 22)) : 0);
  const eclat = (f % 100) / 100;
  const scintille = eclat < 0.16 ? Math.sin((eclat / 0.16) * Math.PI) : 0;

  const silhouette = (
    <g>
      {tenue === "hoodie" ? <path d="M78 96 Q100 118 122 96 L120 84 Q100 100 80 84 Z" fill={T.fonce} /> : null}
      {tenue === "doudoune" ? (
        <path d="M60 100 C70 86 88 84 94 86 L106 86 C112 84 130 86 140 100 Q148 180 146 262 Q100 272 54 262 Q52 180 60 100 Z" fill={T.corps} />
      ) : (
        <path d="M62 100 C72 88 88 86 94 88 L106 88 C112 86 128 88 138 100 L144 262 L56 262 Z" fill={T.corps} />
      )}
      {tenue === "doudoune"
        ? [128, 162, 196, 230].map((yy) => <path key={yy} d={`M58 ${yy} Q100 ${yy + 9} 142 ${yy}`} stroke={TAUPE} strokeWidth={1.8} fill="none" />)
        : null}
      {tenue === "doudoune" ? <path d="M84 90 L84 70 Q100 64 116 70 L116 90 Z" fill={T.corps} /> : null}
      {tenue !== "doudoune" ? (
        <g>
          <path d="M56 248 L144 248 L144 262 L56 262 Z" fill={T.fonce} />
          {tenue === "varsity" ? <path d="M56 253 L144 253" stroke={OR} strokeWidth={2.4} fill="none" /> : null}
        </g>
      ) : null}
    </g>
  );

  const brasManche = (d: number) => {
    const g = d < 0;
    const contour = g ? "M62 100 L48 200 L54 252 L70 250 L72 196 L78 118 Z" : "M138 100 L152 200 L146 252 L130 250 L128 196 L122 118 Z";
    const poignet = g ? "M53 236 L70 235 L70 250 L54 252 Z" : "M147 236 L130 235 L130 250 L146 252 Z";
    return (
      <g transform={manche(d)}>
        <path d={contour} fill={T.manche} />
        {tenue === "doudoune" ? [140, 180, 218].map((yy) => <path key={yy} d={g ? `M52 ${yy} L74 ${yy + 3}` : `M148 ${yy} L126 ${yy + 3}`} stroke={TAUPE} strokeWidth={1.6} fill="none" />) : null}
        <path d={poignet} fill={T.poignet} />
        {tenue === "varsity" ? <path d={g ? "M53 241 L70 240" : "M147 241 L130 240"} stroke={OR} strokeWidth={2} fill="none" /> : null}
        {!g && etiquette ? (
          <g transform={`rotate(${balancier.toFixed(2)} 138 252)`}>
            <path d="M138 252 L138 276" strokeWidth={1.4} fill="none" />
            <path d="M138 272 L162 280 L162 304 L114 304 L114 280 Z" fill={PAPIER} strokeWidth={1.8} />
            <circle cx="138" cy="279" r="2.4" fill={CREME} strokeWidth={1.2} />
            <text x="138" y="299" textAnchor="middle" fontFamily={SLAB} fontSize="11" fill={ROUGE} stroke="none">{etiquette}</text>
          </g>
        ) : null}
      </g>
    );
  };

  return (
    <svg width="1080" height="1920" style={{ position: "absolute", inset: 0, overflow: "visible" }} aria-hidden="true">
      <defs>
        <clipPath id={`tete-${id}`}><ellipse cx="100" cy="42" rx="18" ry="23" /></clipPath>
        <radialGradient id={`ombre-${id}`}><stop offset="0" stopColor="#2a241f" stopOpacity="0.32" /><stop offset="1" stopColor="#2a241f" stopOpacity="0" /></radialGradient>
      </defs>
      <g transform={`translate(${x + glisse} ${y}) scale(${s})`} stroke={INK} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
        <ellipse cx="100" cy="438" rx="78" ry="13" fill={`url(#ombre-${id})`} stroke="none" />
        {/* socle tournant : les rivets avancent avec la rotation */}
        <ellipse cx="100" cy="433" rx="46" ry="10" fill={NOIR} />
        <ellipse cx="100" cy="429" rx="46" ry="9" fill="none" stroke={OR} strokeWidth={2} />
        {[0, 1, 2, 3, 4, 5].map((k) => {
          const phi = th + (k * Math.PI) / 3;
          return Math.cos(phi) > 0 ? <circle key={k} cx={100 + 40 * Math.sin(phi)} cy={430 + 7 * Math.cos(phi)} r={2.4} fill={OR_CLAIR} stroke="none" /> : null;
        })}
        {sacs ? (
          <g>
            <path d="M12 371 Q24 352 36 371" fill="none" /><rect x="-4" y="371" width="54" height="66" fill={PAPIER} />
            <text x="23" y="402" textAnchor="middle" fontFamily={SERIF} fontWeight={700} fontSize="7.5" fill={NOIR} stroke="none">GOLDEALS</text>
            <path d="M58 383 Q68 366 78 383" fill="none" /><rect x="48" y="383" width="42" height="54" fill={NOIR} />
            <text x="69" y="414" textAnchor="middle" fontFamily={SERIF} fontWeight={700} fontSize="9" fill={OR} stroke="none">CLUB</text>
          </g>
        ) : null}
        <g transform={`rotate(${bascule.toFixed(2)} 100 432)`}>
          {/* pied en laiton */}
          <rect x="97" y="300" width="6" height="128" fill={OR} strokeWidth={1.6} />
          <path d="M64 262 L136 262 C134 285 118 300 100 302 C82 300 66 285 64 262 Z" fill={FORME} transform={`translate(100 0) scale(${W.toFixed(3)} 1) translate(-100 0)`} />
          <ellipse cx="100" cy="302" rx="9" ry="4" fill={OR} strokeWidth={1.6} />
          {/* cou et tête polie */}
          <rect x="93" y="62" width="14" height="34" fill={FORME} />
          {!visiereDevant ? <path d={visiere} fill={T.casquette} /> : null}
          <ellipse cx="100" cy="42" rx="18" ry="23" fill={FORME} />
          <g clipPath={`url(#tete-${id})`} stroke="none">
            <ellipse cx="92" cy="44" rx="5" ry="12" fill="#fff" opacity={0.55} />
            <ellipse cx="112" cy="48" rx="6" ry="16" fill="#b9a585" opacity={0.35} />
          </g>
          <path d="M81 36 Q82 14 100 13 Q118 14 119 36 Z" fill={T.casquette} />
          <circle cx="100" cy="13" r="2.6" fill={OR} strokeWidth={1.2} />
          <g transform={detail(1)} opacity={avant}>
            <text x="100" y="32" textAnchor="middle" fontFamily={SLAB} fontSize="11" fill={OR} stroke="none">G</text>
          </g>
          {visiereDevant ? <path d={visiere} fill={T.casquette} /> : null}
          {scintille > 0 ? (
            <path d="M90 26 L92 31 L97 33 L92 35 L90 40 L88 35 L83 33 L88 31 Z" fill="#fff" stroke="none" transform={`translate(90 33) scale(${scintille.toFixed(2)}) translate(-90 -33)`} />
          ) : null}
          {/* vêtement : manche arrière, buste, détails, manche avant */}
          {brasManche(gaucheDevant ? 38 : -38)}
          <g transform={`translate(100 0) scale(${W.toFixed(3)} 1) translate(-100 0)`}>{silhouette}</g>
          <g transform={detail(1)} opacity={avant}>
            {tenue === "varsity" ? (
              <g>
                <path d="M86 92 Q100 104 114 92" stroke={CREME} strokeWidth={6} fill="none" />
                <path d="M86 92 Q100 104 114 92" stroke={OR} strokeWidth={2} fill="none" />
                <path d="M100 100 L100 248" strokeWidth={1.6} fill="none" />
                {[124, 152, 180, 208, 236].map((yy) => <circle key={yy} cx="100" cy={yy} r="2.6" fill={CREME} strokeWidth={1} />)}
                <text x="80" y="168" textAnchor="middle" fontFamily={SLAB} fontSize="30" fill={OR} stroke={CREME} strokeWidth={1.4} paintOrder="stroke">G</text>
              </g>
            ) : null}
            {tenue === "doudoune" ? (
              <g>
                <path d="M100 76 L100 262" stroke={OR} strokeWidth={3} fill="none" />
                <rect x="96" y="96" width="8" height="14" rx="2" fill={OR} strokeWidth={1} />
                <rect x="70" y="112" width="22" height="9" fill={OR} stroke="none" />
                <text x="81" y="119" textAnchor="middle" fontFamily={SANS} fontWeight={700} fontSize="5.5" fill={NOIR} stroke="none">GOLDEALS</text>
              </g>
            ) : null}
            {tenue === "hoodie" ? (
              <g>
                <path d="M92 100 L90 150 M108 100 L110 150" stroke={CREME} strokeWidth={2.4} fill="none" />
                <rect x="87" y="148" width="6" height="8" fill={OR} strokeWidth={1} /><rect x="107" y="148" width="6" height="8" fill={OR} strokeWidth={1} />
                <path d="M70 196 L130 196 L136 240 L64 240 Z" fill={T.fonce} />
                <text x="100" y="140" textAnchor="middle" fontFamily={SCRIPT} fontSize="22" fill={CREME} stroke="none">Goldeals</text>
              </g>
            ) : null}
          </g>
          <g transform={detail(-1)} opacity={arriere}>
            {tenue === "varsity" ? (
              <g>
                <text x="100" y="150" textAnchor="middle" fontFamily={SLAB} fontSize="15" fill={OR} stroke={CREME} strokeWidth={1} paintOrder="stroke">GOLDEALS</text>
                <text x="100" y="186" textAnchor="middle" fontFamily={SCRIPT} fontSize="26" fill={CREME} stroke="none">Club</text>
              </g>
            ) : null}
            {tenue === "hoodie" ? <path d="M78 96 Q100 104 122 96 L118 150 Q100 162 82 150 Z" fill={T.fonce} /> : null}
            {tenue === "doudoune" ? <text x="100" y="132" textAnchor="middle" fontFamily={SANS} fontWeight={700} fontSize="9" letterSpacing="2" fill={OR} stroke="none">GOLDEALS</text> : null}
          </g>
          {brasManche(gaucheDevant ? -38 : 38)}
        </g>
      </g>
    </svg>
  );
};

// ── Petits éléments ────────────────────────────────────────────────
const Eclats: React.FC<{ x: number; y: number; r: number; debut: number; couleur?: string }> = ({ x, y, r, debut, couleur = OR_CLAIR }) => {
  const f = useCurrentFrame();
  const k = p(f, debut, 10);
  if (f < debut || f > debut + 14) return null;
  return (
    <svg width="1080" height="1920" style={{ position: "absolute", inset: 0 }} aria-hidden="true">
      {Array.from({ length: 10 }, (_, i) => {
        const a = (i / 10) * TAU, r1 = r * (0.9 + 0.5 * k), r2 = r * (1.1 + 0.8 * k);
        return <path key={i} d={`M${x + r1 * Math.cos(a)} ${y + r1 * Math.sin(a)} L${x + r2 * Math.cos(a)} ${y + r2 * Math.sin(a)}`} stroke={couleur} strokeWidth={8} strokeLinecap="round" opacity={1 - k} />;
      })}
    </svg>
  );
};

/** Logo du site (le mot GOLDEALS CLUB de logo.png), tel quel. */
const Logo: React.FC<{ largeur: number; style?: React.CSSProperties; clair?: boolean }> = ({ largeur, style, clair }) => {
  const k = largeur / 649;
  return (
    <div style={{ width: largeur, height: 65 * k, overflow: "hidden", position: "relative", ...style }}>
      <Img src={staticFile("logo.png")} style={{ position: "absolute", width: 960 * k, height: 614 * k, left: -155 * k, top: -266 * k,
        mixBlendMode: clair ? "screen" : "multiply", filter: clair ? "invert(1) sepia(0.6) saturate(2.4) hue-rotate(5deg) brightness(1.05)" : undefined }} />
    </div>
  );
};

// ── Scène 1 : accroche ─────────────────────────────────────────────
const Accroche: React.FC<{ mode: SoldesVintageProps["mode"]; deal: SoldesDeal }> = ({ mode, deal }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const lettres = "SOLDES".split("");
  const produit = p(f, 20, 24);
  const tampon = spring({ frame: f - 48, fps, config: { damping: 16, mass: 0.7 } });
  return (
    <AbsoluteFill>
      <div style={{ position: "absolute", top: 220, left: 0, right: 0, display: "flex", justifyContent: "center", gap: 6 }}>
        {lettres.map((l, i) => {
          const k = spring({ frame: f - 4 - i * 4, fps, config: { damping: 13, mass: 0.6, stiffness: 140 } });
          return (
            <span key={i} style={{ display: "inline-block", fontFamily: SLAB, fontSize: 200, lineHeight: 1, color: ROUGE, transform: `translateY(${((1 - k) * -340).toFixed(1)}px)`,
              opacity: Math.min(1, k * 3), textShadow: `7px 7px 0 ${BORDEAUX}, -3px -3px 0 ${CREME}, 3px -3px 0 ${CREME}, -3px 3px 0 ${CREME}` }}>{l}</span>
          );
        })}
      </div>
      <div style={{ position: "absolute", top: 500, left: 0, right: 0, display: "flex", justifyContent: "center", opacity: p(f, 30, 12), transform: `translateY(${(1 - p(f, 30, 12)) * 24}px)` }}>
        <Logo largeur={600} />
      </div>
      <div style={{ position: "absolute", top: 596, left: 0, right: 0, textAlign: "center", fontFamily: SANS, fontWeight: 600, fontSize: 30, letterSpacing: 8, color: BORDEAUX, opacity: p(f, 36, 12) }}>
        {mode === "pendant" ? "LES MEILLEURES AFFAIRES DU JOUR" : "SOLDES D'HIVER · MERCREDI 6 JANVIER"}
      </div>
      <div style={{ position: "absolute", left: 40, top: 980, width: 620, height: 520, display: "flex", alignItems: "center", justifyContent: "center",
        perspective: 1200 }}>
        <div style={{ position: "absolute", bottom: 20, width: "80%", height: 60, borderRadius: "50%", background: "radial-gradient(ellipse at center, rgba(42,36,31,0.28) 0%, rgba(42,36,31,0) 70%)", opacity: produit }} />
        <Img src={fichier(deal.imageUrl)} style={{ maxWidth: "100%", maxHeight: "100%", objectFit: "contain", opacity: Math.min(1, produit * 1.5),
          transform: `translateX(${(1 - produit) * -260}px) rotateY(${(1 - produit) * 48}deg) scale(${0.7 + 0.3 * produit})` }} />
      </div>
      <Eclats x={500} y={980} r={120} debut={48} />
      <div style={{ position: "absolute", left: 500 - 125, top: 980 - 125, width: 250, height: 250, borderRadius: "50%", background: ROUGE, boxShadow: `0 0 0 8px ${CREME}, 0 18px 40px rgba(0,0,0,0.25)`,
        display: "flex", alignItems: "center", justifyContent: "center", color: CREME, fontFamily: SLAB, fontSize: 74, opacity: Math.min(1, tampon * 2),
        transform: `rotate(${-10 - (1 - tampon) * 12}deg) scale(${2.2 - 1.2 * tampon})` }}>
        −{Math.round(deal.discountPercent)}%
      </div>
      <Mannequin id="accroche" x={620} y={720} s={2.0} entree={10} tours={[70]} tenue="varsity" sacs etiquette="SOLDES" />
      <Etoile x={120} y={720} r={34} periode={90} decalage={20} />
      <Etoile x={980} y={180} r={28} periode={110} decalage={60} />
      <Etoile x={150} y={1700} r={26} periode={100} decalage={0} />
    </AbsoluteFill>
  );
};

// ── Scène 2 : une offre ────────────────────────────────────────────
const Offre: React.FC<{ deal: SoldesDeal; index: number; total: number; prix: number }> = ({ deal, index, total, prix }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const enseigne = spring({ frame: f - 4, fps, config: { damping: 15, mass: 0.7 } });
  const produit = p(f, 6, 22);
  const flottement = Math.sin((TAU * f) / 90) * 6;
  const chute = spring({ frame: f - prix, fps, config: { damping: 15, mass: 0.6 } });
  const barre = p(f, prix - 2, 6);
  // étiquette : descend au bout de sa ficelle, se balance (pendule amorti), relancée quand le prix tombe
  const descente = p(f, 14, 14);
  const t1 = Math.max(0, f - 22) / fps, t2 = Math.max(0, f - prix - 4) / fps;
  const balancier = 20 * Math.exp(-t1 / 0.9) * Math.cos((TAU * t1) / 1.1) + (f > prix + 4 ? 9 * Math.exp(-t2 / 0.6) * Math.sin((TAU * t2) / 0.9) : 0);
  const compteur = p(f, 10, 8);
  return (
    <AbsoluteFill>
      <div style={{ position: "absolute", left: 80, top: 230, height: 180, perspective: 1400, display: "flex" }}>
        <div style={{ height: "100%", transformOrigin: "50% 0%", transform: `rotateX(${(1 - enseigne) * -88}deg)`, borderRadius: 26, background: NOIR,
          boxShadow: `inset 0 0 0 8px ${NOIR}, inset 0 0 0 12px ${OR}, 0 20px 40px rgba(0,0,0,0.25)`, display: "flex", alignItems: "center", gap: 26, padding: "0 40px", boxSizing: "border-box" }}>
          <span style={{ fontFamily: SCRIPT, fontSize: 82, color: OR_CLAIR, lineHeight: 1 }}>chez</span>
          <div style={{ background: PAPIER, borderRadius: 14, padding: "14px 26px", display: "flex", alignItems: "center" }}>
            <Img src={fichier(deal.merchantLogo)} style={{ height: (deal.logoCarre ? 96 : 70) * (deal.logoEchelle || 1), width: "auto", maxWidth: 380, objectFit: "contain" }} />
          </div>
        </div>
      </div>
      <div style={{ position: "absolute", left: 820, top: 254, display: "flex", gap: 6, perspective: 600 }}>
        <div style={{ width: 64, height: 104, background: NOIR, color: CREME, fontFamily: SLAB, fontSize: 64, display: "flex", alignItems: "center",
          justifyContent: "center", borderRadius: 8, transform: `rotateX(${(1 - compteur) * 90}deg)` }}>{index + 1}</div>
        <div style={{ alignSelf: "center", fontFamily: SLAB, fontSize: 44, color: NOIR }}>/</div>
        <div style={{ width: 64, height: 104, background: NOIR, color: OR_CLAIR, fontFamily: SLAB, fontSize: 64, display: "flex", alignItems: "center",
          justifyContent: "center", borderRadius: 8 }}>{total}</div>
      </div>
      <div style={{ position: "absolute", left: 90, top: 500, width: 900, height: 680, display: "flex", alignItems: "center", justifyContent: "center", perspective: 1400 }}>
        <div style={{ position: "absolute", bottom: 26, width: "74%", height: 70, borderRadius: "50%", background: "radial-gradient(ellipse at center, rgba(42,36,31,0.26) 0%, rgba(42,36,31,0) 70%)", opacity: produit }} />
        <Img src={fichier(deal.imageUrl)} style={{ maxWidth: "100%", maxHeight: "100%", objectFit: "contain", opacity: Math.min(1, produit * 1.6),
          transform: `translate(${(1 - produit) * 320}px, ${(1 - produit) * 220 + flottement * produit}px) rotateY(${(1 - produit) * -42}deg) scale(${(0.62 + 0.38 * produit) * (1 + 0.03 * p(f, 28, 90))})` }} />
      </div>
      <div style={{ position: "absolute", left: 90, right: 120, top: 1196, opacity: p(f, 12, 10) }}>
        <div style={{ fontFamily: SANS, fontWeight: 600, fontSize: 32, letterSpacing: 8, color: BORDEAUX, textTransform: "uppercase" }}>{deal.brand}</div>
        <div style={{ marginTop: 10, fontFamily: SERIF, fontSize: 44, lineHeight: 1.2, color: NOIR, display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden", maxWidth: 820 }}>{deal.title}</div>
      </div>
      <div style={{ position: "absolute", left: 90, top: 1370, display: "flex", flexDirection: "column", gap: 4 }}>
        <span style={{ position: "relative", alignSelf: "flex-start", fontFamily: SERIF, fontSize: 60, color: TAUPE, opacity: 0.9 * p(f, 8, 10), whiteSpace: "nowrap" }}>
          {euros(deal.originalPrice)}
          <span style={{ position: "absolute", left: -6, top: "52%", height: 6, width: `${(barre * 108).toFixed(1)}%`, background: ROUGE, transform: "rotate(-4deg)" }} />
        </span>
        <span style={{ fontFamily: SLAB, fontSize: 150, lineHeight: 1.05, color: NOIR, opacity: Math.min(1, chute * 2), display: "inline-block", transformOrigin: "left center",
          transform: `scale(${1.5 - 0.5 * chute}) rotate(${(1 - chute) * -6}deg)`, textShadow: `5px 5px 0 ${OR}` }}>{euros(deal.salePrice)}</span>
      </div>
      <Eclats x={300} y={1530} r={150} debut={prix} />
      <div style={{ position: "absolute", left: 900, top: 600, width: 0, height: 0, transform: `rotate(${balancier.toFixed(2)}deg)` }}>
        <div style={{ position: "absolute", left: -6, top: -6, width: 12, height: 12, borderRadius: 6, background: OR }} />
        <div style={{ position: "absolute", left: -1.5, top: 0, width: 3, height: 380 * descente, background: INK }} />
        <div style={{ position: "absolute", left: -110, top: 380 * descente - 10, width: 220, height: 110, opacity: descente }}>
          <svg width="220" height="110" viewBox="0 0 220 110" aria-hidden="true">
            <path d="M110 4 L206 28 L206 106 L14 106 L14 28 Z" fill={PAPIER} stroke={INK} strokeWidth={3} />
            <circle cx="110" cy="20" r="7" fill={CREME} stroke={INK} strokeWidth={2} />
            <text x="110" y="86" textAnchor="middle" fontFamily={SLAB} fontSize="50" fill={ROUGE}>−{Math.round(deal.discountPercent)}%</text>
          </svg>
        </div>
      </div>
      <Mannequin id={`offre-${index}`} x={760} y={1296} s={1.3} entree={4} tours={[prix + 4]} tenue={(["doudoune", "hoodie", "varsity"] as Tenue[])[index % 3]} />
      <Etoile x={980} y={1150} r={24} periode={96} decalage={30} />
      <Etoile x={110} y={1330} r={22} periode={120} decalage={80} />
    </AbsoluteFill>
  );
};

// ── Scène 3 : la décapotable et son coffre (le montage) ────────────
const nombreFr = (v: number) => Math.round(v).toString().replace(/\B(?=(\d{3})+(?!\d))/g, " ");

/** Compteur mécanique : chaque chiffre est un rouleau qui tourne jusqu'à sa valeur. */
const Compteur: React.FC<{ valeur: number; debut: number; duree: number }> = ({ valeur, debut, duree }) => {
  const f = useCurrentFrame();
  const v = valeur * interpolate(f, [debut, debut + duree], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.out(Easing.cubic) });
  const chiffres = Math.round(valeur).toString().length;
  const H = 150;
  const cases: React.ReactNode[] = [];
  for (let i = 0; i < chiffres; i++) {
    const rang = chiffres - 1 - i;
    // odomètre : les unités tournent en continu, chaque rang ne bascule que pendant la retenue
    const base = Math.pow(10, rang);
    const pos = rang === 0 ? v % 10 : (Math.floor(v / base) % 10) + Math.max(0, Math.min(1, (v % base) - (base - 1)));
    if (i > 0 && rang % 3 === 2) cases.push(<div key={`e${i}`} style={{ width: 26 }} />);
    cases.push(
      <div key={i} style={{ width: 104, height: H, background: NOIR, borderRadius: 12, overflow: "hidden", position: "relative",
        boxShadow: `inset 0 0 0 4px ${NOIR}, inset 0 0 0 7px ${OR}, 0 10px 24px rgba(0,0,0,0.22)` }}>
        <div style={{ position: "absolute", left: 0, right: 0, top: 0, transform: `translateY(${(-pos * H).toFixed(1)}px)` }}>
          {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 0].map((d, k) => (
            <div key={k} style={{ height: H, display: "flex", alignItems: "center", justifyContent: "center", fontFamily: SLAB, fontSize: 108, color: k % 10 === 0 && i === 0 ? OR_CLAIR : CREME }}>{d}</div>
          ))}
        </div>
        <div style={{ position: "absolute", left: 7, right: 7, top: H / 2 - 1, height: 2, background: "rgba(0,0,0,0.55)" }} />
        <div style={{ position: "absolute", inset: 0, background: "linear-gradient(180deg, rgba(0,0,0,0.45) 0%, rgba(0,0,0,0) 28%, rgba(0,0,0,0) 72%, rgba(0,0,0,0.45) 100%)" }} />
      </div>
    );
  }
  return <div style={{ display: "flex", gap: 8, justifyContent: "center" }}>{cases}</div>;
};

/** Décapotable de profil, tournée vers la droite (sans marque ni logo). */
const Decapotable: React.FC<{ arrivee: number; f: number; couvercle: number; phares: number; reflet: number; tangage: number; rebond: number; roue: number }> = ({ couvercle, phares, reflet, tangage, rebond, roue }) => {
  const rayons = (cx: number) => (
    <g transform={`rotate(${roue.toFixed(1)} ${cx} 124)`}>
      <circle cx={cx} cy="124" r="27" fill={INK} />
      <circle cx={cx} cy="124" r="16" fill={CREME} />
      {[0, 45, 90, 135].map((a) => <path key={a} d={`M${cx} 108 L${cx} 140`} transform={`rotate(${a} ${cx} 124)`} stroke={OR} strokeWidth={2.4} />)}
      <circle cx={cx} cy="124" r="5" fill={OR} />
    </g>
  );
  return (
    <g stroke={INK} strokeWidth={2.4} strokeLinejoin="round" strokeLinecap="round">
      {/* faisceau des phares (vers l'avant = x négatif) */}
      <path d="M14 96 L-190 60 L-190 150 Z" fill={OR_CLAIR} stroke="none" opacity={0.32 * phares} />
      <g transform={`translate(0 ${rebond.toFixed(2)}) rotate(${tangage.toFixed(2)} 210 120)`}>
        {/* coffre : boîtes et sac qui attendent dedans */}
        <rect x="350" y="52" width="40" height="22" fill={PAPIER} />
        <rect x="372" y="44" width="26" height="30" fill={ROUGE} />
        <path d="M10 100 C10 84 26 76 52 74 L100 70 C110 54 124 46 140 46 L150 46 L168 70 L330 72 L410 76 C420 80 424 92 424 104 L424 120 L10 120 Z" fill={ROUGE} />
        <path d="M60 78 C90 74 120 72 160 72" stroke="#fff" strokeOpacity={0.35} strokeWidth={4} fill="none" />
        <path d="M140 46 L170 70" stroke={OR} strokeWidth={4} />
        <path d="M188 72 C192 56 206 50 222 52 L226 72 Z M232 72 L236 50 C250 48 262 56 266 72 Z" fill={BORDEAUX} />
        <path d="M396 78 L420 58 L416 82 Z" fill={ROUGE} />
        <path d="M20 100 L414 100" stroke={OR} strokeWidth={5} />
        <path d="M4 120 L430 120" stroke={OR} strokeWidth={8} />
        {/* reflet qui court sur le chrome */}
        {reflet > 0 && reflet < 1 ? <path d={`M${(430 - 440 * reflet).toFixed(1)} 100 L${(410 - 440 * reflet).toFixed(1)} 100 M${(434 - 440 * reflet).toFixed(1)} 120 L${(404 - 440 * reflet).toFixed(1)} 120`} stroke="#fff" strokeWidth={5} /> : null}
        <circle cx="16" cy="96" r="8" fill={phares > 0.5 ? OR_CLAIR : CREME} />
        <circle cx="418" cy="94" r="5" fill={ROUGE_SOMBRE} />
        {/* couvercle du coffre, charnière côté habitacle */}
        <g transform={`rotate(${(-74 * couvercle).toFixed(1)} 340 73)`}>
          <path d="M340 70 L408 73 L408 79 L340 77 Z" fill={ROUGE} />
        </g>
      </g>
      {rayons(86)}
      {rayons(340)}
    </g>
  );
};

const Montage: React.FC<{ items: SoldesVintageProps["montage"]; nbOffres: number; nbBoutiques: number }> = ({ items, nbOffres, nbBoutiques }) => {
  const f = useCurrentFrame();
  const S = 2.1;
  const arrivee = p(f, 0, 30);
  const X = -1100 + (991 + 1100) * arrivee;
  const t = Math.max(0, f - 28) / 30;
  // freinage : le nez plonge, puis la suspension rebondit deux fois
  const tangage = f < 28 ? -1.2 * arrivee : 2.6 * Math.exp(-t / 0.35) * Math.cos((TAU * t) / 0.45);
  const rebond = f < 28 ? 0 : 5 * Math.exp(-t / 0.35) * Math.sin((TAU * t) / 0.45);
  const roue = -((X + 1100) / (27 * S)) * (180 / Math.PI);
  const phares = f < 34 ? 0 : [34, 35, 38, 39].includes(f) ? 0.3 : 1;
  const couvercle = spring({ frame: f - 38, fps: 30, config: { damping: 12, mass: 0.7 } });
  const coffre = { x: 991 - 372 * S, y: 1483 + 58 * S };
  const places = [[175, 1190, -9], [330, 990, -5], [470, 870, -2], [620, 870, 2], [760, 990, 5], [910, 1190, 9]];
  const n = Math.min(items.length, places.length);
  return (
    <AbsoluteFill>
      <div style={{ position: "absolute", top: 236, left: 0, right: 0, textAlign: "center", fontFamily: SANS, fontWeight: 600, fontSize: 32, letterSpacing: 10, color: BORDEAUX, opacity: p(f, 0, 10) }}>
        ET CE N'EST PAS TOUT
      </div>
      <div style={{ position: "absolute", top: 300, left: 0, right: 0, transform: `scale(${(0.9 + 0.1 * p(f, 0, 12)).toFixed(3)})` }}>
        <Compteur valeur={nbOffres} debut={2} duree={40} />
      </div>
      <div style={{ position: "absolute", top: 452, left: 0, right: 0, textAlign: "center", fontFamily: SCRIPT, fontSize: 132, lineHeight: 1.2, color: ROUGE,
        textShadow: `4px 4px 0 ${CREME}`, clipPath: `inset(0 ${((1 - p(f, 10, 16)) * 100).toFixed(1)}% 0 0)` }}>
        promos
      </div>
      <div style={{ position: "absolute", top: 650, left: 0, right: 0, textAlign: "center", fontFamily: SANS, fontWeight: 600, fontSize: 38, letterSpacing: 3, color: NOIR, opacity: p(f, 20, 10) }}>
        dans {nbBoutiques} boutiques · vérifiées chaque nuit
      </div>
      {/* les articles jaillissent du coffre en arc */}
      {places.slice(0, n).map(([px, py, rot], i) => {
        const d = 46 + i * 6;
        const k = interpolate(f, [d, d + 16], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
        if (k <= 0) return null;
        const pose = spring({ frame: f - d - 14, fps: 30, config: { damping: 10, mass: 0.5 } });
        const x = coffre.x + (px - coffre.x) * k;
        const y = coffre.y + (py - coffre.y) * k - 420 * k * (1 - k);
        const flotte = k >= 1 ? 5 * Math.sin((TAU * (f + i * 9)) / 80) : 0;
        const echelle = 0.25 + 0.75 * k + (k >= 1 ? 0.08 * (1 - pose) : 0);
        return (
          <div key={i} style={{ position: "absolute", left: x - 150, top: y - 120 + flotte, width: 300, height: 240, display: "flex", alignItems: "center", justifyContent: "center",
            transform: `rotate(${(rot + (1 - k) * 160).toFixed(1)}deg) scale(${echelle.toFixed(3)})`, zIndex: i % 2 ? 2 : 1 }}>
            <Img src={fichier(items[i].src)} style={{ maxWidth: "100%", maxHeight: "100%", objectFit: "contain", filter: "drop-shadow(0 14px 14px rgba(42,36,31,0.25))" }} />
          </div>
        );
      })}
      <Eclats x={coffre.x} y={coffre.y - 40} r={130} debut={44} />
      <svg width="1080" height="1920" style={{ position: "absolute", inset: 0, overflow: "visible" }} aria-hidden="true">
        <ellipse cx={X - 215 * S} cy={1483 + 152 * S} rx={470} ry={20} fill="rgba(42,36,31,0.22)" opacity={arrivee} />
        {/* traînées de vitesse, puis petit nuage au freinage */}
        {[0, 1, 2].map((k) => (
          <path key={k} d={`M${X - 440 * S - 40 - k * 60} ${1560 + k * 70} L${X - 440 * S - 260 - k * 60} ${1560 + k * 70}`} stroke={INK} strokeWidth={6} strokeLinecap="round" opacity={0.5 * (1 - arrivee) * (arrivee > 0 ? 1 : 0)} />
        ))}
        {f >= 26 && f < 50 ? [0, 1, 2].map((k) => {
          const q = (f - 26) / 24;
          return <circle key={`n${k}`} cx={X - 440 * S + 30 - k * 46 - q * 60} cy={1790 - k * 14 - q * 30} r={18 + k * 8 + q * 30} fill={CREME} stroke={INK} strokeWidth={2} opacity={0.8 * (1 - q)} />;
        }) : null}
        <g transform={`translate(${X.toFixed(1)} 1483) scale(${-S} ${S})`}>
          <Decapotable arrivee={arrivee} f={f} couvercle={Math.max(0, couvercle)} phares={phares} reflet={interpolate(f, [40, 58], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })}
            tangage={tangage} rebond={rebond} roue={roue} />
        </g>
      </svg>
      <Etoile x={960} y={720} r={26} periode={90} decalage={10} />
      <Etoile x={110} y={860} r={22} periode={110} decalage={50} />
    </AbsoluteFill>
  );
};

// ── Scène 4 : la fin, l'enseigne Goldeals Club ─────────────────────
const Fin: React.FC<{ mode: SoldesVintageProps["mode"] }> = ({ mode }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const enseigne = spring({ frame: f - 2, fps, config: { damping: 14, mass: 0.8 } });
  const W = 920, H = 250, NB = 34;
  // ampoules : s'allument une à une, puis chenillard
  const ampoules: React.ReactNode[] = [];
  const per = 2 * (W + H);
  for (let i = 0; i < NB; i++) {
    let d = (i / NB) * per, bx: number, by: number;
    if (d < W) { bx = d; by = 0; } else if ((d -= W) < H) { bx = W; by = d; } else if ((d -= H) < W) { bx = W - d; by = H; } else { d -= W; bx = 0; by = H - d; }
    const allumee = f >= 6 + i * 0.6 && (f < 32 || (Math.floor(f / 5) + i) % 3 !== 0);
    ampoules.push(<div key={i} style={{ position: "absolute", left: bx - 9, top: by - 9, width: 18, height: 18, borderRadius: 9,
      background: allumee ? "#FFF1C4" : "#5b4a33", boxShadow: allumee ? `0 0 10px 4px ${OR_CLAIR}` : "none" }} />);
  }
  // néon : grésille puis se fixe
  const neon = f < 10 ? 0 : [12, 13, 17, 21, 22].includes(f) ? 0.25 : 1;
  const reflet = interpolate(f, [30, 48], [-0.3, 1.3], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const ecrit = (debut: number) => `inset(-20% ${((1 - p(f, debut, 18)) * 100).toFixed(1)}% -20% 0)`;
  const pouls = 1 + 0.035 * Math.sin(Math.max(0, f - 46) / 5);
  return (
    <AbsoluteFill>
      <div style={{ position: "absolute", left: (1080 - W) / 2, top: 270, width: W, height: H, transformOrigin: "50% 0%",
        transform: `translateY(${((1 - enseigne) * -500).toFixed(1)}px) rotate(${((1 - enseigne) * -4).toFixed(2)}deg)` }}>
        <div style={{ position: "absolute", left: 220, top: -270, width: 4, height: 270, background: INK }} />
        <div style={{ position: "absolute", right: 220, top: -270, width: 4, height: 270, background: INK }} />
        <div style={{ position: "absolute", inset: 0, borderRadius: 24, background: NOIR, overflow: "hidden",
          boxShadow: `inset 0 0 0 10px ${NOIR}, inset 0 0 0 14px ${OR}, 0 26px 50px rgba(0,0,0,0.3)` }}>
          <div style={{ position: "absolute", left: 0, right: 0, top: 70, display: "flex", justifyContent: "center",
            filter: `drop-shadow(0 0 ${(14 * neon).toFixed(1)}px rgba(242,196,90,${(0.85 * neon).toFixed(2)}))`, opacity: 0.35 + 0.65 * neon }}>
            <Logo largeur={780} clair />
          </div>
          <div style={{ position: "absolute", top: 166, left: 0, right: 0, textAlign: "center", fontFamily: SANS, fontWeight: 600, fontSize: 26, letterSpacing: 12, color: OR_CLAIR, opacity: neon }}>
            LES MEILLEURES PROMOS
          </div>
          <div style={{ position: "absolute", top: -40, bottom: -40, width: 120, left: `${(reflet * 100).toFixed(1)}%`, transform: "skewX(-20deg)",
            background: "linear-gradient(90deg, rgba(255,255,255,0) 0%, rgba(255,255,255,0.55) 50%, rgba(255,255,255,0) 100%)" }} />
        </div>
        {ampoules}
      </div>
      <div style={{ position: "absolute", top: 630, left: 0, right: 0, textAlign: "center", fontFamily: SCRIPT, fontSize: 168, lineHeight: 1.1, color: ROUGE,
        textShadow: `5px 5px 0 ${CREME}, 8px 8px 0 ${BORDEAUX}`, clipPath: ecrit(14) }}>On déniche.</div>
      <div style={{ position: "absolute", top: 830, left: 0, right: 0, textAlign: "center", fontFamily: SCRIPT, fontSize: 168, lineHeight: 1.1, color: NOIR,
        textShadow: `5px 5px 0 ${CREME}, 8px 8px 0 ${OR}`, clipPath: ecrit(28) }}>Vous cliquez.</div>
      <div style={{ position: "absolute", top: 1100, left: 0, right: 0, display: "flex", flexDirection: "column", alignItems: "center", opacity: p(f, 38, 10) }}>
        <div style={{ fontFamily: SANS, fontWeight: 700, fontSize: 62, color: NOIR }}>goldealsclub.com</div>
        <div style={{ marginTop: 8, height: 4, width: 480, background: OR, transform: `scaleX(${p(f, 42, 12).toFixed(3)})` }} />
        {mode === "avant" ? (
          <div style={{ marginTop: 26, fontFamily: SANS, fontWeight: 600, fontSize: 32, letterSpacing: 2, color: BORDEAUX }}>Soldes d'hiver : mercredi 6 janvier, dès 8 h</div>
        ) : null}
      </div>
      <div style={{ position: "absolute", top: 1460, left: 90, display: "flex", opacity: Math.min(1, p(f, 44, 8) * 1.5) }}>
        <div style={{ display: "inline-flex", alignItems: "center", gap: 20, background: ROUGE, color: CREME, borderRadius: 999, padding: "26px 52px",
          fontFamily: SLAB, fontSize: 52, letterSpacing: 1, boxShadow: `0 0 0 5px ${CREME}, 0 0 0 9px ${OR}, 0 16px 30px rgba(0,0,0,0.25)`,
          transform: `scale(${(pouls * (0.8 + 0.2 * p(f, 44, 10))).toFixed(4)})`, transformOrigin: "left center" }}>
          LIEN EN BIO
          <svg width="52" height="52" viewBox="0 0 24 24" style={{ transform: `translateX(${(4 * Math.sin(f / 4)).toFixed(1)}px)` }}>
            <path d="M5 12h13M13 6l6 6-6 6" fill="none" stroke={CREME} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </div>
      </div>
      <Mannequin id="fin" x={720} y={1236} s={1.45} entree={6} tours={[54]} tenue="varsity" sacs etiquette="SOLDES" />
      <Etoile x={120} y={1560} r={30} periode={80} decalage={0} />
      <Etoile x={960} y={640} r={26} periode={100} decalage={40} />
      <Etoile x={150} y={560} r={22} periode={90} decalage={20} />
    </AbsoluteFill>
  );
};

/** Volet en rayons : la scène suivante apparaît derrière un rayon d'or qui balaie l'écran comme une aiguille d'horloge. */
const Volet: React.FC<{ children: React.ReactNode; actif: boolean; depart: number }> = ({ children, actif, depart }) => {
  const f = useCurrentFrame();
  if (!actif) return <AbsoluteFill>{children}</AbsoluteFill>;
  const k = p(f, 0, TRANSITION);
  if (k >= 1) return <AbsoluteFill>{children}</AbsoluteFill>;
  const cx = 540, cy = 960, R = 2400, a0 = -90, a1 = -90 + 360 * k;
  const pts = [`${cx}px ${cy}px`];
  for (let a = a0; a <= a1; a += 6) pts.push(`${cx + R * Math.cos((a * Math.PI) / 180)}px ${cy + R * Math.sin((a * Math.PI) / 180)}px`);
  pts.push(`${cx + R * Math.cos((a1 * Math.PI) / 180)}px ${cy + R * Math.sin((a1 * Math.PI) / 180)}px`);
  return (
    <AbsoluteFill>
      <AbsoluteFill style={{ clipPath: `polygon(${pts.join(",")})`, background: CREME }}>
        <Rayons cx={540} cy={1150} decalage={depart} />
        <Papier />
        {children}
      </AbsoluteFill>
      <svg width="1080" height="1920" style={{ position: "absolute", inset: 0 }} aria-hidden="true">
        <g transform={`translate(${cx} ${cy}) rotate(${a1})`}>
          <path d={`M0 -10 L${R} -70 L${R} 70 L0 10 Z`} fill={OR_CLAIR} opacity={0.85} />
        </g>
      </svg>
    </AbsoluteFill>
  );
};

export const SoldesVintage: React.FC<SoldesVintageProps> = ({ mode, deals, hero, montage, nbOffres, nbBoutiques, scenes }) => {
  let debut = 0;
  const total = soldesVintageFrames(scenes);
  return (
    <AbsoluteFill style={{ background: CREME }}>
      <Rayons cx={540} cy={1150} />
      <Papier />
      {scenes.map((s, n) => {
        const from = debut;
        debut += s.frames;
        const duree = Math.min(total - from, s.frames + (n < scenes.length - 1 ? TRANSITION : 0));
        let contenu: React.ReactNode = null;
        if (s.id === "accroche") contenu = <Accroche mode={mode} deal={deals[hero] || deals[0]} />;
        else if (/^o\d+$/.test(s.id)) {
          const i = Number(s.id.slice(1)) - 1;
          if (deals[i]) contenu = <Offre deal={deals[i]} index={i} total={deals.length} prix={s.prix ?? Math.round(s.frames * 0.45)} />;
        } else if (s.id === "montage") contenu = <Montage items={montage} nbOffres={nbOffres} nbBoutiques={nbBoutiques} />;
        else if (s.id === "fin") contenu = <Fin mode={mode} />;
        return (
          <Sequence key={s.id} from={from} durationInFrames={duree}>
            <Volet actif={n > 0} depart={from}>{contenu}</Volet>
          </Sequence>
        );
      })}
      {/* cadre d'affiche : marge crème et double filet, comme une affiche imprimée */}
      <div style={{ position: "absolute", inset: 0, boxShadow: `inset 0 0 0 22px ${CREME}, inset 0 0 0 26px ${BORDEAUX}, inset 0 0 0 34px ${CREME}, inset 0 0 0 36px ${OR}`, pointerEvents: "none" }} />
    </AbsoluteFill>
  );
};
