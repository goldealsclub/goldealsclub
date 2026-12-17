/**
 * Couverture (miniature) des vidéos quotidiennes : même gabarit pour toutes les
 * vidéos, aux couleurs et polices du site (ivoire, noir, Syne + Sora), pour un
 * profil Instagram / TikTok homogène.
 *
 * Format 1080 × 1920. Tout l'essentiel tient dans la zone centrale 3:4
 * (y 240 → 1680) : c'est ce que montrent les grilles de profil.
 */
import React, { useLayoutEffect, useRef, useState } from "react";
import { AbsoluteFill, Img, continueRender, delayRender, cancelRender, staticFile } from "remotion";
import { deals, edition } from "./data";

const IVORY = "#f8f5f1";
const INK = "#111111";
const TAUPE = "#484441";
const SAND = "#e8e1d6";

const FONTS = [
  { family: "Syne", weight: "700", file: "syne-latin-700-normal.woff2" },
  { family: "Syne", weight: "800", file: "syne-latin-800-normal.woff2" },
  { family: "Sora", weight: "400", file: "sora-latin-400-normal.woff2" },
  { family: "Sora", weight: "600", file: "sora-latin-600-normal.woff2" },
];
if (typeof document !== "undefined" && typeof FontFace !== "undefined") {
  const handle = delayRender("Polices de la couverture");
  Promise.all(
    FONTS.map(async ({ family, weight, file }) => {
      const face = new FontFace(family, `url(${staticFile(`fonts/${file}`)}) format("woff2")`, { weight, style: "normal" });
      document.fonts.add(await face.load());
    }),
  )
    .then(() => continueRender(handle))
    .catch((err) => cancelRender(err));
}

export type CoverProps = {
  /** « Sneakers », « Vêtements »… (par défaut : l'édition des données) */
  themeLabel?: string;
  /** « 3 décembre » */
  dateLabel?: string;
  /** Produit mis en avant (index dans la sélection du jour) */
  heroIndex?: number;
};

// Ajuste la taille d'un texte sur une ligne pour qu'il tienne dans `max` px (mesure réelle,
// une fois les polices chargées).
function useFit(max: number, start: number, min: number) {
  const ref = useRef<HTMLSpanElement>(null);
  const [size, setSize] = useState(start);
  const [handle] = useState(() => delayRender("Ajustement du texte"));
  useLayoutEffect(() => {
    document.fonts.ready.then(() => {
      const el = ref.current;
      if (el) {
        // offsetWidth : largeur de mise en page, sans les transformations (la story affiche
        // la couverture réduite, ce qui fausserait la mesure).
        const w = el.offsetWidth;
        if (w > max) setSize(Math.max(min, Math.floor((start * max) / w)));
      }
      continueRender(handle);
    });
  }, [handle, max, min, start]);
  return { ref, size };
}

export const Cover: React.FC<CoverProps> = ({ themeLabel, dateLabel, heroIndex = 0 }) => {
  const hero = deals[heroIndex] || deals[0];
  const label = themeLabel || edition || "Bons plans";
  const title = useFit(940, 200, 90);
  const pct = useFit(196, 84, 48);
  const maxPct = Math.max(0, ...deals.map((d) => Math.round(d.discountPercent || 0)));
  const count = deals.length;
  const date = dateLabel || new Date().toLocaleDateString("fr-FR", { day: "numeric", month: "long", timeZone: "Europe/Paris" });

  return (
    <AbsoluteFill style={{ background: IVORY, color: INK, fontFamily: "Sora" }}>
      {/* Logo (le PNG a un fond blanc : « multiply » le fond dans l'ivoire) */}
      <div style={{ position: "absolute", top: 262, left: 0, right: 0, height: 64, overflow: "hidden", display: "flex", justifyContent: "center" }}>
        <Img src={staticFile("logo.png")} style={{ width: 640, height: 416, marginTop: -176, mixBlendMode: "multiply" }} />
      </div>
      <div style={{ position: "absolute", top: 352, left: 0, right: 0, textAlign: "center",
        fontWeight: 600, fontSize: 26, letterSpacing: 6, textTransform: "uppercase", color: TAUPE }}>
        {label === "Pépite" ? `La pépite du ${date}` : `Sélection du ${date}`}
      </div>

      {/* Titre du thème */}
      <div style={{ position: "absolute", top: 410, left: 0, right: 0, height: 200, display: "flex", alignItems: "center", justifyContent: "center", whiteSpace: "nowrap",
        fontFamily: "Syne", fontWeight: 800, lineHeight: 1, letterSpacing: -3 }}>
        <span ref={title.ref} style={{ fontSize: title.size }}>{label}</span>
      </div>

      {/* Produit du jour sur un disque sable */}
      <div style={{ position: "absolute", left: 140, top: 640, width: 800, height: 800, borderRadius: "50%", background: SAND }} />
      <div style={{ position: "absolute", left: 250, top: 1352, width: 580, height: 56, borderRadius: "50%",
        background: "radial-gradient(ellipse at center, rgba(17,17,17,0.22) 0%, rgba(17,17,17,0) 70%)" }} />
      {hero ? (
        // Les détourages ont un liseré blanc d'1 px sur leurs bords : on le rogne (clip) avant l'ombre.
        <div style={{ position: "absolute", left: 150, top: 640, width: 780, height: 780, filter: "drop-shadow(0 26px 30px rgba(17,17,17,0.18))" }}>
          <Img src={hero.imageUrl} style={{ width: "100%", height: "100%", objectFit: "contain", clipPath: "inset(4px)" }} />
        </div>
      ) : null}

      {/* Pastille de réduction */}
      {maxPct > 0 ? (
        <div style={{ position: "absolute", right: 64, top: 610, width: 264, height: 264, borderRadius: "50%", background: INK, color: IVORY,
          display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", transform: "rotate(-8deg)" }}>
          {count > 1 && <div style={{ fontWeight: 600, fontSize: 26, letterSpacing: 1, marginBottom: 4 }}>jusqu'à</div>}
          <span ref={pct.ref} style={{ fontFamily: "Syne", fontWeight: 800, fontSize: pct.size, lineHeight: 1, letterSpacing: -2, whiteSpace: "nowrap" }}>-{maxPct}&nbsp;%</span>
        </div>
      ) : null}

      {/* Bas de la zone visible */}
      <div style={{ position: "absolute", top: 1468, left: 0, right: 0, textAlign: "center",
        fontFamily: "Syne", fontWeight: 700, fontSize: 56, letterSpacing: -1 }}>
        {count > 1 ? `${count} bons plans du jour` : "Le bon plan du jour"}
      </div>
      <div style={{ position: "absolute", top: 1562, left: 0, right: 0, display: "flex", justifyContent: "center" }}>
        <div style={{ border: `2px solid ${INK}`, borderRadius: 999, padding: "10px 30px", fontWeight: 600, fontSize: 28 }}>
          goldealsclub.com
        </div>
      </div>
    </AbsoluteFill>
  );
};
