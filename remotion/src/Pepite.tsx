/**
 * « Pépite du jour » (17/12/2026, 2e version, direction « luxe ») : vidéo d'UN produit, bien
 * distincte des sélections ivoire : fond noir profond, or champagne en aplat, typographie
 * serif fine (Playfair Display) et capitales très espacées, beaucoup d'air, mouvements lents
 * et fluides (aucun rebond, aucun flash).
 *
 * L'essentiel est lisible dès la 1re image (PÉPITE, le produit, la remise, le prix) ; ensuite
 * le filet doré se trace, un reflet passe sur le produit, les détails et « Lien en bio »
 * apparaissent en fondu. 240 images (8 s) = 4 mesures à 120 BPM : la vidéo boucle en rythme
 * avec sa musique (public/audio/pepite-beat.mp3, scripts/audio/pepite-beat.py).
 */
import React from "react";
import { AbsoluteFill, Img, Easing, cancelRender, continueRender, delayRender, interpolate, staticFile, useCurrentFrame } from "remotion";
import { deals, nbPromos } from "./data";
import { LayoutQA, SAFE_ZONE as SAFE } from "./lib/LayoutQA";

export const PEPITE_FRAMES = 240;
const BEAT = 15; // 120 BPM à 30 i/s
const MESURE = BEAT * 4;

const FONTS = [
  { family: "Playfair Display", weight: "500", file: "playfair-display-latin-500-normal.woff2" },
  { family: "Playfair Display", weight: "400", file: "playfair-display-latin-400-normal.woff2" },
  { family: "Inter", weight: "400", file: "inter-latin-400-normal.woff2" },
  { family: "Inter", weight: "500", file: "inter-latin-500-normal.woff2" },
];
if (typeof document !== "undefined" && typeof FontFace !== "undefined") {
  const handle = delayRender("Polices de la pépite");
  Promise.all(FONTS.map(async ({ family, weight, file }) => {
    const face = new FontFace(family, `url(${staticFile(`fonts/${file}`)}) format("woff2")`, { weight, style: "normal" });
    document.fonts.add(await face.load());
  })).then(() => continueRender(handle)).catch((err) => cancelRender(err));
}

const NOIR = "#0a0a0a";
const CHAMPAGNE = "#c9a86a";
const IVOIRE = "#f3efe6";
const GRIS = "rgba(243,239,230,0.52)";
const SERIF = "Playfair Display";
const SANS = "Inter";

const prix = (n: number) =>
  `${Number(n).toLocaleString("fr-FR", { minimumFractionDigits: Number.isInteger(Number(n)) ? 0 : 2, maximumFractionDigits: 2 })} €`;
const doux = Easing.bezier(0.22, 1, 0.36, 1);
const entre = (frame: number, a: number, b: number) =>
  interpolate(frame, [a, b], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: doux });

const MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];

export const Pepite: React.FC = () => {
  const frame = useCurrentFrame();
  const d = deals[0];
  if (!d) return <AbsoluteFill style={{ background: NOIR }} />;
  const remise = d.originalPrice > d.salePrice ? Math.round((1 - d.salePrice / d.originalPrice) * 100) : Math.round(d.discountPercent || 0);
  const now = new Date();
  const date = `${now.getDate()} ${MOIS[now.getMonth()]}`.toUpperCase();
  const largeur = SAFE.right - SAFE.left;

  // Lent travelling avant sur le produit pendant toute la vidéo.
  const zoom = interpolate(frame, [0, PEPITE_FRAMES], [1, 1.05]);
  // Filet doré sous « PÉPITE », tracé en 0,8 s.
  const filet = entre(frame, 0, 24);
  // Reflet qui passe sur le produit au début de la 1re et de la 3e mesure.
  const reflet = (debut: number) => interpolate(frame, [debut, debut + 32], [-0.4, 1.4], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.inOut(Easing.quad) });
  const r = frame < MESURE * 2 ? reflet(10) : reflet(MESURE * 2 + 10);
  // Projecteur qui respire très légèrement avec la musique (une fois par mesure).
  const souffle = 0.92 + 0.08 * (0.5 + 0.5 * Math.cos(((frame % MESURE) / MESURE) * Math.PI * 2));
  // Détails en fondu, appel à l'action un peu plus tard.
  const details = entre(frame, 8, 30);
  const cta = entre(frame, 30, 54);
  const souligne = entre(frame, 46, 76);
  const fleche = 6 * Math.sin(((frame % (MESURE * 2)) / (MESURE * 2)) * Math.PI * 2);
  const nb = Math.floor((nbPromos || 0) / 100) * 100;
  const boutique = (d.merchant || "").replace(/\s+(FR|EU|BE)$/i, "");

  const etiquette: React.CSSProperties = { fontFamily: SANS, fontWeight: 500, textTransform: "uppercase" };

  return (
    <AbsoluteFill style={{ background: NOIR, color: IVOIRE }}>
      <LayoutQA checkpoints={[{ frame: 60, scene: "pepite" }, { frame: 200, scene: "fin" }]} fonts={[SERIF, SANS]} />

      {/* Projecteur chaud, très doux, derrière le produit */}
      <div style={{
        position: "absolute", left: 540 - 520, top: 700 - 520, width: 1040, height: 1040, borderRadius: "50%",
        background: "radial-gradient(circle, rgba(201,168,106,0.16) 0%, rgba(201,168,106,0.06) 38%, rgba(10,10,10,0) 68%)",
        opacity: souffle,
      }} />
      {/* Ombre au sol */}
      <div style={{
        position: "absolute", left: 540 - 300, top: 905, width: 600, height: 60, borderRadius: "50%",
        background: "radial-gradient(ellipse at center, rgba(0,0,0,0.75) 0%, rgba(0,0,0,0) 70%)", filter: "blur(6px)",
      }} />

      {/* En-tête */}
      <div style={{ position: "absolute", top: SAFE.top + 30, left: SAFE.left, width: largeur, textAlign: "center" }}>
        <div style={{ ...etiquette, fontSize: 17, letterSpacing: 12, color: CHAMPAGNE, opacity: 0.85 }}>Goldeals Club</div>
        <div style={{ marginTop: 26, fontFamily: SERIF, fontWeight: 500, fontSize: 96, lineHeight: 1, letterSpacing: 20, color: CHAMPAGNE, paddingLeft: 20 }}>
          PÉPITE
        </div>
        <div style={{ margin: "22px auto 0", width: 160 * filet, height: 1, background: CHAMPAGNE }} />
        <div style={{ ...etiquette, marginTop: 20, fontSize: 17, letterSpacing: 8, color: GRIS }}>Du jour · {date}</div>
      </div>

      {/* Produit, avec un reflet discret qui le traverse */}
      <div style={{
        position: "absolute", top: SAFE.top + 290, left: 50, right: 50, height: 440,
        display: "flex", alignItems: "center", justifyContent: "center", transform: `scale(${zoom})`,
      }}>
        <div style={{ position: "relative", width: 840, height: 440, display: "flex" }}>
          {/* Les détourages ont un liseré d'1 px sur leurs bords : on le rogne, comme sur la couverture. */}
          <Img src={d.imageUrl} style={{ width: 840, height: 440, objectFit: "contain", clipPath: "inset(4px)" }} />
          <div style={{
            position: "absolute", inset: 0, pointerEvents: "none", mixBlendMode: "screen",
            background: `linear-gradient(105deg, rgba(255,255,255,0) ${r * 100 - 18}%, rgba(255,244,220,0.38) ${r * 100}%, rgba(255,255,255,0) ${r * 100 + 18}%)`,
            WebkitMaskImage: `url(${d.imageUrl})`, maskImage: `url(${d.imageUrl})`,
            WebkitMaskSize: "contain", maskSize: "contain", WebkitMaskRepeat: "no-repeat", maskRepeat: "no-repeat",
            WebkitMaskPosition: "center", maskPosition: "center",
          }} />
        </div>
      </div>

      {/* Remise et prix */}
      <div style={{ position: "absolute", top: SAFE.top + 770, left: SAFE.left, width: largeur, textAlign: "center" }}>
        <div style={{ fontFamily: SERIF, fontWeight: 500, fontSize: 150, lineHeight: 1, color: CHAMPAGNE, letterSpacing: 2 }}>
          −{remise} %
        </div>
        <div style={{ marginTop: 26, display: "flex", alignItems: "baseline", justifyContent: "center", gap: 22 }}>
          <span style={{ fontFamily: SANS, fontWeight: 500, fontSize: 58, letterSpacing: 1 }}>{prix(d.salePrice)}</span>
          {d.originalPrice > d.salePrice && (
            <span style={{ fontFamily: SANS, fontWeight: 400, fontSize: 26, color: GRIS }}>
              au lieu de <span style={{ textDecoration: "line-through" }}>{prix(d.originalPrice)}</span>
            </span>
          )}
        </div>
      </div>

      {/* Article, boutique, garantie */}
      <div style={{ position: "absolute", top: SAFE.top + 1018, left: SAFE.left + 20, width: largeur - 40, textAlign: "center", opacity: details }}>
        <div style={{ margin: "0 auto 26px", width: 64, height: 1, background: CHAMPAGNE, opacity: 0.6 }} />
        <div style={{ fontFamily: SERIF, fontWeight: 400, fontSize: 32, lineHeight: 1.25, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
          {d.title}
        </div>
        <div style={{ ...etiquette, marginTop: 14, fontSize: 15, letterSpacing: 4, color: GRIS, whiteSpace: "nowrap" }}>
          {boutique ? `${boutique} · boutique officielle · ` : ""}prix vérifié
        </div>
      </div>

      {/* Appel à l'action, sobre */}
      <div style={{ position: "absolute", top: SAFE.top + 1142, left: SAFE.left, width: largeur, textAlign: "center", opacity: cta }}>
        <div style={{ display: "inline-flex", alignItems: "center", gap: 16, ...etiquette, fontSize: 20, letterSpacing: 8, color: CHAMPAGNE }}>
          <span>Lien en bio</span>
          <span style={{ display: "inline-block", transform: `translateX(${fleche}px)`, letterSpacing: 0 }}>→</span>
        </div>
        <div style={{ margin: "12px auto 0", width: 236 * souligne, height: 1, background: CHAMPAGNE, opacity: 0.7 }} />
        {nb > 0 && (
          <div style={{ fontFamily: SANS, fontWeight: 400, marginTop: 14, fontSize: 15, letterSpacing: 3, color: "rgba(243,239,230,0.38)", textTransform: "uppercase" }}>
            Repérée parmi {nb.toLocaleString("fr-FR")} promos vérifiées
          </div>
        )}
      </div>
    </AbsoluteFill>
  );
};
