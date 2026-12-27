/**
 * Vidéo des soldes « American vintage » (direction validée par Goldy le 27/12/2026, storyboard de la planche
 * « Soldes American Vintage »). Même scénario et même voix que SoldesVoix, habillé comme une affiche des années 50
 * qui prend vie : chaque élément est un calque animé à part.
 *
 * Calques, du fond vers l'avant : papier vieilli → rayons du soleil (rotation continue + pulsation) → étoiles →
 * décor → Goldie (pin-up streetwear : respiration, clignements, clin d'œil, cheveux et jupe au vent) → produit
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

// ── Goldie, la pin-up streetwear ───────────────────────────────────
type GoldieProps = { x: number; y: number; s: number; entree?: number; clinOeil?: number; montre?: boolean; veste?: string; jupe?: string; sacs?: boolean };
const Goldie: React.FC<GoldieProps> = ({ x, y, s, entree = 0, clinOeil = -1, montre = false, veste = NOIR, jupe = ROUGE, sacs = true }) => {
  const f = useCurrentFrame();
  const glisse = (1 - p(f, entree, 22)) * 720;
  const souffle = 1 + 0.009 * Math.sin((TAU * f) / 84);
  const vent = Math.sin((TAU * f) / 72);
  const tete = 2 * Math.sin((TAU * f) / 120) + (f > clinOeil && f < clinOeil + 22 && clinOeil >= 0 ? 5 * Math.sin(((f - clinOeil) / 22) * Math.PI) : 0);
  const cligne = [38, 112, 196].some((b) => f >= b && f < b + 4);
  const clin = clinOeil >= 0 && f >= clinOeil + 4 && f < clinOeil + 16;
  const oeilD = cligne || clin ? 0.12 : 1;
  const oeilG = cligne ? 0.12 : 1;
  return (
    <svg width="1080" height="1920" style={{ position: "absolute", inset: 0, overflow: "visible" }} aria-hidden="true">
      <g transform={`translate(${x + glisse} ${y}) scale(${s})`} stroke={INK} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round">
        {sacs ? (
          <g transform={`rotate(${2 * vent} 146 208)`}>
            <path d="M170 224 Q180 206 190 224" fill="none" /><rect x="158" y="224" width="44" height="58" fill={NOIR} />
            <text x="180" y="257" textAnchor="middle" fontFamily={SERIF} fontWeight={700} fontSize="9" fill={OR} stroke="none">CLUB</text>
            <path d="M151 210 Q162 190 173 210" fill="none" /><rect x="138" y="210" width="48" height="64" fill={PAPIER} />
            <text x="162" y="246" textAnchor="middle" fontFamily={SERIF} fontWeight={700} fontSize="8" fill={NOIR} stroke="none">GOLDEALS</text>
          </g>
        ) : null}
        {/* jambes, chaussettes, sneakers */}
        <path d="M80 318 L92 318 L90 404 L81 404 Z M108 318 L120 318 L122 404 L112 404 Z" fill={PEAU} />
        <rect x="80" y="392" width="12" height="16" fill="#fff" /><rect x="111" y="392" width="12" height="16" fill="#fff" />
        <path d="M98 408 L84 406 C74 406 64 412 60 420 L60 428 L100 428 Z" fill="#fff" />
        <path d="M104 408 L118 406 C128 406 138 412 142 420 L142 428 L102 428 Z" fill="#fff" />
        <path d="M68 420 Q80 414 94 418 M110 418 Q124 414 136 420" stroke={ROUGE} strokeWidth={3} fill="none" />
        <path d="M57 426 L103 426 L103 437 L57 437 Z M99 426 L145 426 L145 437 L99 437 Z" fill={CREME} />
        {/* jupe plissée : se balance au vent depuis la taille */}
        <g transform={`translate(100 182) skewX(${2.2 * vent}) translate(-100 -182)`}>
          <path d="M70 182 L130 182 L156 318 L44 318 Z" fill={jupe} />
          <path d="M82 184 L66 316 L77 316 Z M106 184 L112 316 L123 316 Z" fill={ROUGE_SOMBRE} stroke="none" />
          <path d="M82 184 L66 316 M94 184 L88 316 M106 184 L112 316 M118 184 L134 316" strokeWidth={1.6} fill="none" />
        </g>
        {/* buste : respiration */}
        <g transform={`translate(100 182) scale(1 ${souffle}) translate(-100 -182)`}>
          <path d="M86 84 L114 84 L112 150 L88 150 Z" fill={CREME} />
          <path d="M64 90 C72 80 86 80 92 84 L90 182 L66 182 C62 150 60 118 64 90 Z" fill={veste} />
          <path d="M136 90 C128 80 114 80 108 84 L110 182 L134 182 C138 150 140 118 136 90 Z" fill={veste} />
          <path d="M70 100 C68 130 68 150 70 170" stroke="#fff" strokeOpacity={0.25} strokeWidth={3} fill="none" />
          <path d="M86 82 Q100 90 114 82" stroke={OR} strokeWidth={4} fill="none" />
          <path d="M66 180 L90 180 M110 180 L134 180" stroke={OR} strokeWidth={5} fill="none" />
          {montre ? (
            <g>
              <path d="M64 88 L70 104 L-6 60 L-14 48 Z" fill={veste} />
              <circle cx="-16" cy="46" r="6" fill={PEAU} />
              <path d="M-20 42 L-30 34" strokeWidth={3} fill="none" />
            </g>
          ) : (
            <g>
              <path d="M64 92 L40 146 L54 154 L76 114 Z" fill={veste} />
              <path d="M40 146 L54 154 L76 180 L66 188 Z" fill={veste} />
              <circle cx="72" cy="184" r="6" fill={PEAU} />
            </g>
          )}
          <path d="M136 92 L152 150 L152 200 L138 200 L136 150 L126 112 Z" fill={veste} />
          <path d="M138 198 L152 198" stroke={OR} strokeWidth={4} fill="none" />
          <circle cx="146" cy="208" r="6" fill={PEAU} />
        </g>
        {/* tête : léger mouvement, cheveux et nœud du bandana au vent */}
        <g transform={`rotate(${tete.toFixed(2)} 100 78)`}>
          <path d="M95 67 L95 82 M105 67 L105 82" fill="none" />
          <g transform={`rotate(${1.5 * vent} 100 40)`}><ellipse cx="100" cy="40" rx="27" ry="25" fill={BORDEAUX} /></g>
          <ellipse cx="100" cy="47" rx="16" ry="21" fill={PEAU} />
          <ellipse cx="100" cy="21" rx="21" ry="9" fill={BORDEAUX} />
          <path d="M86 17 Q98 12 110 16" stroke={CREME} strokeOpacity={0.45} strokeWidth={2} fill="none" />
          <path d="M78 29 Q100 19 122 29" stroke={ROUGE} strokeWidth={7} fill="none" />
          <g transform={`rotate(${8 * Math.sin((TAU * f) / 40)} 121 26)`}><path d="M120 25 L133 14 L129 31 Z M120 25 L135 29 L124 35 Z" fill={ROUGE} /></g>
          <path d="M90 39 Q94 37 98 39 M102 39 Q106 37 110 39" strokeWidth={1.6} fill="none" />
          <g transform={`translate(94 46) scale(1 ${oeilG}) translate(-94 -46)`}><ellipse cx="94" cy="46" rx="2.6" ry="3.2" fill={INK} stroke="none" /></g>
          <g transform={`translate(106 46) scale(1 ${oeilD}) translate(-106 -46)`}><ellipse cx="106" cy="46" rx="2.6" ry="3.2" fill={INK} stroke="none" /></g>
          {clin ? <path d="M102 46 Q106 49 110 46" strokeWidth={2} fill="none" /> : null}
          <circle cx="89" cy="54" r="4" fill={ROUGE} fillOpacity={0.22} stroke="none" /><circle cx="111" cy="54" r="4" fill={ROUGE} fillOpacity={0.22} stroke="none" />
          <path d={clin ? "M94 57 Q100 62 106 57" : "M95 57 Q100 60 105 57"} stroke={ROUGE} strokeWidth={2.8} fill="none" />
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
      <Goldie x={600} y={720} s={2.0} entree={10} clinOeil={70} />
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
      <Goldie x={760} y={1296} s={1.3} entree={-30} clinOeil={prix + 10} montre sacs={false} veste={NOIR} jupe={ROUGE} />
      <Etoile x={980} y={1150} r={24} periode={96} decalage={30} />
      <Etoile x={110} y={1330} r={22} periode={120} decalage={80} />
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

export const SoldesVintage: React.FC<SoldesVintageProps> = ({ mode, deals, hero, scenes }) => {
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
        }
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
