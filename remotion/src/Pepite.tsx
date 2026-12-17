/**
 * « Pépite du jour » (17/12/2026) : vidéo d'UN produit, avec sa propre identité, bien
 * distincte des sélections ivoire : fond noir, or de la marque Goldeals, éclats qui
 * scintillent, rayons de lumière, et tout calé sur le tempo de la musique (128 BPM).
 *
 * Tout l'essentiel est à l'écran dès la 1re image (le mot PÉPITE, le produit, la remise,
 * le prix) ; ensuite : tampon « Prix vérifié », puis l'appel à l'action « lien en bio ».
 * 225 images (7,5 s) = 16 temps à 128 BPM : la vidéo boucle sans à-coup avec la musique
 * (public/audio/pepite-beat.mp3, scripts/audio/pepite-beat.py).
 */
import React from "react";
import { AbsoluteFill, Img, continueRender, delayRender, cancelRender, interpolate, staticFile, useCurrentFrame, Easing } from "remotion";
import { deals, nbPromos } from "./data";
import { LayoutQA, SAFE_ZONE as SAFE } from "./lib/LayoutQA";

export const PEPITE_FRAMES = 225;
const BEAT = (30 * 60) / 128; // 14,06 images par temps

const FONTS = [
  { family: "Syne", weight: "800", file: "syne-latin-800-normal.woff2" },
  { family: "Bebas Neue", weight: "400", file: "bebas-neue-latin-400-normal.woff2" },
  { family: "Sora", weight: "400", file: "sora-latin-400-normal.woff2" },
  { family: "Sora", weight: "600", file: "sora-latin-600-normal.woff2" },
];
if (typeof document !== "undefined" && typeof FontFace !== "undefined") {
  const handle = delayRender("Polices de la pépite");
  Promise.all(FONTS.map(async ({ family, weight, file }) => {
    const face = new FontFace(family, `url(${staticFile(`fonts/${file}`)}) format("woff2")`, { weight, style: "normal" });
    document.fonts.add(await face.load());
  })).then(() => continueRender(handle)).catch((err) => cancelRender(err));
}

const NOIR = "#0c0a06";
const OR_CLAIR = "#ffe9a3";
const OR = "#f2c14e";
const OR_FONCE = "#b07d1a";
const BLANC = "#fbf7ee";

const prix = (n: number) =>
  `${Number(n).toLocaleString("fr-FR", { minimumFractionDigits: Number.isInteger(Number(n)) ? 0 : 2, maximumFractionDigits: 2 })} €`;

/** Dégradé or avec un reflet qui balaie le texte (position 0 → 1). */
const texteOr = (reflet: number): React.CSSProperties => ({
  backgroundImage: `linear-gradient(105deg, ${OR_FONCE} 0%, ${OR} 30%, ${OR_CLAIR} 42%, #fffdf3 48%, ${OR_CLAIR} 54%, ${OR} 66%, ${OR_FONCE} 100%)`,
  backgroundSize: "300% 100%",
  backgroundPosition: `${100 - reflet * 100}% 0%`,
  WebkitBackgroundClip: "text",
  backgroundClip: "text",
  color: "transparent",
});

/** Étoile à 4 branches (éclat). */
const Eclat: React.FC<{ x: number; y: number; taille: number; phase: number; frame: number }> = ({ x, y, taille, phase, frame }) => {
  const v = (Math.sin((frame / (BEAT * 2)) * Math.PI * 2 + phase) + 1) / 2; // scintille sur 2 temps
  const s = taille * (0.55 + 0.45 * v);
  return (
    <svg width={s * 2} height={s * 2} viewBox="-1 -1 2 2"
      style={{ position: "absolute", left: x - s, top: y - s, opacity: 0.35 + 0.65 * v, filter: `drop-shadow(0 0 ${s / 3}px ${OR})` }}>
      <path d="M0,-1 C0.08,-0.2 0.2,-0.08 1,0 C0.2,0.08 0.08,0.2 0,1 C-0.08,0.2 -0.2,0.08 -1,0 C-0.2,-0.08 -0.08,-0.2 0,-1Z" fill={OR_CLAIR} />
    </svg>
  );
};

const Diamant: React.FC<{ taille: number }> = ({ taille }) => (
  <svg width={taille} height={taille} viewBox="0 0 24 24" style={{ display: "block" }}>
    <defs>
      <linearGradient id="g-diamant" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor={OR_CLAIR} /><stop offset="0.5" stopColor={OR} /><stop offset="1" stopColor={OR_FONCE} />
      </linearGradient>
    </defs>
    <path d="M6 3h12l4 6-10 12L2 9z" fill="url(#g-diamant)" />
    <path d="M2 9h20M8.5 3 12 9l3.5-6M12 9v12" stroke={NOIR} strokeOpacity="0.35" strokeWidth="0.8" fill="none" />
  </svg>
);

export const Pepite: React.FC = () => {
  const frame = useCurrentFrame();
  const d = deals[0];
  if (!d) return <AbsoluteFill style={{ background: NOIR }} />;
  const remise = d.originalPrice > d.salePrice ? Math.round((1 - d.salePrice / d.originalPrice) * 100) : Math.round(d.discountPercent || 0);

  // Pulsation sur chaque temps (décroissance rapide après le kick).
  const depuisTemps = frame % BEAT;
  const pulse = Math.exp(-depuisTemps / 3.5);
  // Reflet qui balaie « PÉPITE » : au début, puis toutes les 2 mesures.
  const reflet = interpolate((frame % (BEAT * 8)), [0, 22], [0, 1], { extrapolateRight: "clamp", easing: Easing.out(Easing.cubic) });
  const zoomProduit = interpolate(frame, [0, 24], [1.08, 1], { extrapolateRight: "clamp", easing: Easing.out(Easing.cubic) })
    * (1 + 0.012 * Math.sin((frame / (BEAT * 4)) * Math.PI * 2));
  const flotte = 10 * Math.sin((frame / (BEAT * 4)) * Math.PI * 2);
  const rayons = frame * 0.35;
  // Tampon « Prix vérifié » sur le 3e temps.
  const t0 = Math.round(BEAT * 2);
  const tampon = interpolate(frame, [t0, t0 + 6], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.out(Easing.back(2)) });
  // Appel à l'action : rebond à la 3e mesure.
  const t1 = Math.round(BEAT * 8);
  const cta = 1 + 0.08 * Math.exp(-Math.max(0, frame - t1) / 5) * (frame >= t1 ? 1 : 0) + 0.025 * pulse;
  const fleche = 6 * Math.sin((frame / BEAT) * Math.PI);

  // Coup de zoom sur le produit et la remise à chaque début de mesure (pas de flash : pas de saut d'image).
  // Montée sur 2 images puis retombée : un coup franc, sans à-coup.
  const xm = frame % (BEAT * 4);
  const punch = frame < 2 ? 0 : xm < 2 ? xm / 2 : Math.exp(-(xm - 2) / 6);
  const bascule = 3 * Math.sin((frame / (BEAT * 2)) * Math.PI);
  const largeur = SAFE.right - SAFE.left;
  const nb = Math.floor((nbPromos || 0) / 100) * 100;

  return (
    <AbsoluteFill style={{ background: `radial-gradient(120% 80% at 50% 42%, #2a1f0a 0%, #17120a 45%, ${NOIR} 100%)`, color: BLANC, fontFamily: "Sora" }}>
      <LayoutQA checkpoints={[{ frame: 40, scene: "pepite" }, { frame: 160, scene: "fin" }]} fonts={["Syne", "Bebas Neue", "Sora"]} />

      {/* Rayons de lumière derrière le produit */}
      <div style={{
        position: "absolute", left: 540 - 760, top: 730 - 760, width: 1520, height: 1520, borderRadius: "50%",
        background: `repeating-conic-gradient(from ${rayons}deg, rgba(242,193,78,0.10) 0deg 7deg, rgba(242,193,78,0) 7deg 22deg)`,
        WebkitMaskImage: "radial-gradient(circle, rgba(0,0,0,1) 0%, rgba(0,0,0,0.6) 35%, rgba(0,0,0,0) 62%)",
        maskImage: "radial-gradient(circle, rgba(0,0,0,1) 0%, rgba(0,0,0,0.6) 35%, rgba(0,0,0,0) 62%)",
      }} />
      {/* Halo doré qui bat au tempo */}
      <div style={{
        position: "absolute", left: 540 - 420, top: 730 - 420, width: 840, height: 840, borderRadius: "50%",
        background: `radial-gradient(circle, rgba(242,193,78,${0.30 + 0.12 * pulse}) 0%, rgba(242,193,78,0.10) 40%, rgba(242,193,78,0) 70%)`,
        transform: `scale(${1 + 0.04 * pulse})`,
      }} />

      {/* En-tête : marque + PÉPITE DU JOUR */}
      <div style={{ position: "absolute", top: SAFE.top + 10, left: SAFE.left, width: largeur, textAlign: "center" }}>
        <div style={{ fontWeight: 600, fontSize: 22, letterSpacing: 10, color: OR, opacity: 0.8, textTransform: "uppercase" }}>
          Goldeals Club
        </div>
        <div style={{ marginTop: 14, display: "flex", alignItems: "center", justifyContent: "center", gap: 22 }}>
          <Diamant taille={58} />
          <span style={{ fontFamily: "Syne", fontWeight: 800, fontSize: 120, lineHeight: 1, letterSpacing: -2, ...texteOr(reflet) }}>PÉPITE</span>
          <Diamant taille={58} />
        </div>
        <div style={{ marginTop: 10, fontWeight: 600, fontSize: 30, letterSpacing: 12, color: BLANC, textTransform: "uppercase" }}>
          du jour
        </div>
      </div>

      {/* Produit */}
      <div style={{
        position: "absolute", top: SAFE.top + 270, left: 70, right: 70, height: 500,
        display: "flex", alignItems: "center", justifyContent: "center",
        transform: `translateY(${flotte}px) scale(${zoomProduit * (1 + 0.03 * punch)}) rotate(${bascule}deg)`,
        filter: "drop-shadow(0 40px 40px rgba(0,0,0,0.55))",
      }}>
        {/* Les détourages ont un liseré d'1 px sur leurs bords : on le rogne, comme sur la couverture. */}
        <Img src={d.imageUrl} style={{ maxWidth: "92%", maxHeight: "100%", width: "auto", height: "auto", objectFit: "contain", clipPath: "inset(4px)" }} />
      </div>

      {/* Éclats */}
      {[[150, 560, 26, 0], [920, 520, 22, 1.7], [120, 880, 18, 3.1], [950, 840, 30, 0.8], [300, 480, 16, 2.4], [990, 680, 18, 4.2], [600, 465, 14, 5.1]]
        .map(([x, y, s, p], i) => <Eclat key={i} x={x} y={y} taille={s} phase={p} frame={frame} />)}

      {/* Remise + prix */}
      <div style={{
        position: "absolute", top: SAFE.top + 780, left: SAFE.left, width: largeur,
        display: "flex", alignItems: "center", justifyContent: "center", gap: 34,
      }}>
        <div style={{ fontFamily: "Bebas Neue", fontSize: 220, lineHeight: 0.85, letterSpacing: 2, transform: `scale(${1 + 0.03 * pulse + 0.04 * punch})`, ...texteOr(0.5) }}>
          -{remise}%
        </div>
        <div style={{ position: "relative" }}>
          <div style={{ fontWeight: 600, fontSize: 84, lineHeight: 1, color: BLANC }}>{prix(d.salePrice)}</div>
          {d.originalPrice > d.salePrice && (
            <div style={{ marginTop: 10, fontSize: 34, color: "rgba(251,247,238,0.55)" }}>
              au lieu de <span style={{ textDecoration: "line-through" }}>{prix(d.originalPrice)}</span>
            </div>
          )}
          {/* Tampon « Prix vérifié » */}
          <div style={{
            position: "absolute", right: -6, top: -78, padding: "8px 16px", border: `3px solid ${OR}`, borderRadius: 10,
            fontWeight: 600, fontSize: 22, letterSpacing: 4, color: OR, textTransform: "uppercase", whiteSpace: "nowrap",
            transform: `rotate(-8deg) scale(${interpolate(tampon, [0, 1], [1.8, 1])})`, opacity: tampon,
          }}>✓ Prix vérifié</div>
        </div>
      </div>

      {/* Article et boutique */}
      <div style={{
        position: "absolute", top: SAFE.top + 985, left: SAFE.left + 10, width: largeur - 20, textAlign: "center",
        lineHeight: 1.25,
      }}>
        <div style={{ fontSize: 32, color: "rgba(251,247,238,0.9)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{d.title}</div>
        {d.merchant ? <div style={{ fontSize: 24, marginTop: 6, color: "rgba(251,247,238,0.55)" }}>chez {d.merchant.replace(/\s+(FR|EU|BE)$/i, "")} · boutique officielle</div> : null}
      </div>

      {/* Appel à l'action */}
      <div style={{ position: "absolute", top: SAFE.top + 1080, left: SAFE.left, width: largeur, display: "flex", justifyContent: "center" }}>
        <div style={{
          display: "flex", alignItems: "center", gap: 14, padding: "18px 34px", borderRadius: 999,
          background: `linear-gradient(180deg, ${OR_CLAIR} 0%, ${OR} 55%, ${OR_FONCE} 100%)`, color: NOIR,
          fontWeight: 600, fontSize: 30, letterSpacing: 1, transform: `scale(${cta})`,
          boxShadow: `0 0 ${30 + 30 * pulse}px rgba(242,193,78,0.45)`,
        }}>
          <span>Lien en bio · goldealsclub.com</span>
          <span style={{ display: "inline-block", transform: `translate(${fleche}px, ${-fleche}px)` }}>↗</span>
        </div>
      </div>
      {nb > 0 && (
        <div style={{ position: "absolute", top: SAFE.top + 1172, left: SAFE.left, width: largeur, textAlign: "center", fontSize: 20, letterSpacing: 3, color: "rgba(251,247,238,0.55)", textTransform: "uppercase" }}>
          Repérée parmi {nb.toLocaleString("fr-FR")} promos vérifiées
        </div>
      )}
    </AbsoluteFill>
  );
};
