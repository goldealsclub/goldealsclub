/**
 * « Pépite du jour » (17/12/2026, 4e version) : vidéo d'UN produit, noir et or champagne,
 * bien distincte des sélections ivoire. Tout est grand et lisible sur téléphone, et tout
 * bouge en rythme avec la musique (120 BPM, 1 temps = 15 images, 1 mesure = 60 images) :
 *   - « PÉPITE » : lettres qui tombent une à une, reflet doré qui court sur les lettres à
 *     chaque mesure, petite vague des lettres sur chaque premier temps ;
 *   - « DU JOUR » : se resserre en arrivant, filets dorés tracés de part et d'autre ;
 *   - produit : arrive, flotte doucement, reflet qui le traverse ;
 *   - remise : compteur 0 → −N %, puis « frappe », et pulsation à chaque demi-mesure ;
 *   - prix, garanties, bouton « Lien en bio » : entrées successives, bouton qui bat la mesure ;
 *   - fines poussières d'or qui montent en arrière-plan.
 * 240 images (8 s) = 4 mesures : la vidéo boucle en rythme avec public/audio/pepite-beat.mp3.
 */
import React from "react";
import { AbsoluteFill, Img, Easing, cancelRender, continueRender, delayRender, interpolate, staticFile, useCurrentFrame } from "remotion";
import { deals, nbPromos } from "./data";
import { LayoutQA, SAFE_ZONE as SAFE } from "./lib/LayoutQA";

export const PEPITE_FRAMES = 240;
const BEAT = 15; // 120 BPM à 30 i/s
const MESURE = BEAT * 4;

const FONTS = [
  { family: "Playfair Display", weight: "600", file: "playfair-display-latin-600-normal.woff2" },
  { family: "Playfair Display", weight: "700", file: "playfair-display-latin-700-normal.woff2" },
  { family: "Inter", weight: "500", file: "inter-latin-500-normal.woff2" },
  { family: "Inter", weight: "600", file: "inter-latin-600-normal.woff2" },
  { family: "Inter", weight: "700", file: "inter-latin-700-normal.woff2" },
];
if (typeof document !== "undefined" && typeof FontFace !== "undefined") {
  const handle = delayRender("Polices de la pépite");
  Promise.all(FONTS.map(async ({ family, weight, file }) => {
    const face = new FontFace(family, `url(${staticFile(`fonts/${file}`)}) format("woff2")`, { weight, style: "normal" });
    document.fonts.add(await face.load());
  })).then(() => continueRender(handle)).catch((err) => cancelRender(err));
}

const NOIR = "#0a0a0a";
const CHAMPAGNE = "#d4b274";
const IVOIRE = "#f5f1e8";
const GRIS = "rgba(245,241,232,0.72)";
const OR_TEXTE = "linear-gradient(180deg, #f6e5bb 0%, #e2c48a 45%, #b98f4f 100%)";
const OR_BOUTON = "linear-gradient(180deg, #ecd39c 0%, #d4b274 55%, #b68c4c 100%)";
const SERIF = "Playfair Display";
const SANS = "Inter";

const CX = (SAFE.left + SAFE.right) / 2; // centre de la zone lisible (la colonne d'icônes est à droite)
const LARGEUR = SAFE.right - SAFE.left;

const prix = (n: number) =>
  `${Number(n).toLocaleString("fr-FR", { minimumFractionDigits: Number.isInteger(Number(n)) ? 0 : 2, maximumFractionDigits: 2 })} €`;
const doux = Easing.bezier(0.22, 1, 0.36, 1);
const rebond = Easing.out(Easing.back(1.7));
const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
const entre = (frame: number, a: number, b: number, easing = doux) => interpolate(frame, [a, b], [0, 1], { ...clamp, easing });
/** Impulsion qui retombe en douceur après `debut` (0 avant). */
const impulsion = (frame: number, debut: number, duree = 8) => (frame < debut ? 0 : Math.exp(-(frame - debut) / duree));
/** Petite bosse de 0 à 1 puis 0, sur `duree` images à partir de `debut`. */
const bosse = (frame: number, debut: number, duree = 12) =>
  frame < debut || frame > debut + duree ? 0 : Math.sin(((frame - debut) / duree) * Math.PI);

const MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];

// Poussières d'or : positions fixes (générateur pseudo-aléatoire à graine), aucun hasard au rendu.
const POUSSIERES = (() => {
  let s = 20261217;
  const rnd = () => { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296; };
  return Array.from({ length: 26 }, () => ({
    x: 40 + rnd() * 1000, y0: rnd() * 1920, vitesse: 1.2 + rnd() * 2.4, taille: 3 + rnd() * 5,
    phase: rnd() * Math.PI * 2, derive: 10 + rnd() * 24, eclat: 0.18 + rnd() * 0.3,
  }));
})();

const Coche: React.FC = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" style={{ flex: "none" }}>
    <path d="M4 12.5l5 5L20 6.5" fill="none" stroke={CHAMPAGNE} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export const Pepite: React.FC = () => {
  const frame = useCurrentFrame();
  const d = deals[0];
  if (!d) return <AbsoluteFill style={{ background: NOIR }} />;
  const remise = d.originalPrice > d.salePrice ? Math.round((1 - d.salePrice / d.originalPrice) * 100) : Math.round(d.discountPercent || 0);
  const now = new Date();
  const date = `${now.getDate()} ${MOIS[now.getMonth()]}`.toUpperCase();
  const boutique = (d.merchant || "").replace(/\s+(FR|EU|BE)$/i, "");
  const nb = Math.floor((nbPromos || 0) / 100) * 100;

  // Premiers temps des mesures 2 à 4, et demi-mesures.
  const temps1 = [MESURE, MESURE * 2, MESURE * 3];
  const demi = [MESURE + 30, MESURE * 2 + 30, MESURE * 3 + 30];

  // ---- En-tête « PÉPITE DU JOUR » ----
  const lettres = "PÉPITE".split("");
  const reflets = [22, 82, 142, 202]; // un reflet qui court sur les lettres à chaque mesure
  const lettre = (i: number) => {
    const debut = i * 2.5;
    const p = entre(frame, debut, debut + 14, rebond);
    const vague = temps1.reduce((v, t) => v + bosse(frame, t + i * 2, 12), 0);
    const eclat = reflets.reduce((v, t) => v + Math.exp(-(((frame - (t + i * 3)) / 3.5) ** 2)), 0);
    return {
      opacity: entre(frame, debut, debut + 6, Easing.linear),
      transform: `translateY(${(1 - p) * -90 - vague * 16}px) scale(${1.5 - 0.5 * p})`,
      filter: `blur(${Math.max(0, (1 - entre(frame, debut, debut + 10)) * 10)}px) brightness(${1 + 0.55 * eclat}) drop-shadow(0 0 ${10 + 22 * eclat}px rgba(233,196,120,${0.35 + 0.4 * eclat}))`,
    };
  };
  const pulsTitre = 1 + temps1.reduce((v, t) => v + 0.05 * impulsion(frame, t, 7), 0);
  const duJour = entre(frame, 8, 26);
  const filets = entre(frame, 16, 34);

  // ---- Produit ----
  const arrivee = entre(frame, 0, 18);
  const flotte = Math.sin((frame / (MESURE * 2)) * Math.PI * 2);
  const zoom = interpolate(frame, [0, PEPITE_FRAMES], [1, 1.03]);
  const reflet = (debut: number) => interpolate(frame, [debut, debut + 30], [-0.4, 1.4], { ...clamp, easing: Easing.inOut(Easing.quad) });
  const r = frame < MESURE * 2 ? reflet(20) : reflet(MESURE * 2 + 20);
  const souffle = 0.85 + 0.15 * Math.exp(-((frame % MESURE) / 20));

  // ---- Remise : compteur puis frappe ----
  const compte = entre(frame, 14, 38, Easing.out(Easing.cubic));
  const valeur = Math.round(remise * compte);
  const frappe = impulsion(frame, 38, 5);
  const pulsRemise = 1 + 0.14 * frappe + demi.reduce((v, t) => v + 0.05 * impulsion(frame, t, 6), 0);
  const halo = 0.25 + 0.75 * frappe + demi.reduce((v, t) => v + 0.4 * impulsion(frame, t, 6), 0);

  // ---- Prix, article, garanties ----
  const prixIn = entre(frame, 30, 46);
  const ancienIn = entre(frame, 38, 52);
  const barre = entre(frame, 48, 62);
  const titreIn = entre(frame, 44, 60);
  const boutiqueIn = entre(frame, 50, 64);
  const puce = (debut: number) => ({ opacity: entre(frame, debut, debut + 6, Easing.linear), transform: `scale(${0.5 + 0.5 * entre(frame, debut, debut + 12, rebond)})` });
  const tailleTitre = Math.max(28, Math.min(44, Math.floor(820 / Math.max(1, d.title.length * 0.5))));

  // ---- Bouton « Lien en bio » : bat chaque temps ----
  const boutonIn = entre(frame, 70, 84, rebond);
  const depuisTemps = (frame - 90) % BEAT;
  const battement = frame >= 90 ? Math.exp(-depuisTemps / 4) : 0;
  const pulsBouton = 1 + 0.04 * battement;
  const fleche = 9 * battement;
  const eclatBouton = frame >= 100 ? interpolate((frame - 100) % MESURE, [0, 24], [-0.3, 1.3], clamp) : -1;

  // ---- Compteur « Repérée parmi N promos » ----
  const nbAff = Math.round((nb * entre(frame, 82, 112, Easing.out(Easing.cubic))) / 100) * 100;
  const noteIn = entre(frame, 80, 92);

  const capitales: React.CSSProperties = { fontFamily: SANS, textTransform: "uppercase" };
  const bloc = (top: number): React.CSSProperties => ({ position: "absolute", top, left: SAFE.left, width: LARGEUR, textAlign: "center" });

  return (
    <AbsoluteFill style={{ background: NOIR, color: IVOIRE, overflow: "hidden" }}>
      <LayoutQA checkpoints={[{ frame: 110, scene: "pepite" }, { frame: 210, scene: "fin" }]} fonts={[SERIF, SANS]} />

      {/* Fond : halo chaud derrière le produit, qui respire à chaque mesure */}
      <div style={{
        position: "absolute", left: CX - 560, top: 700 - 560, width: 1120, height: 1120, borderRadius: "50%",
        background: "radial-gradient(circle, rgba(212,178,116,0.20) 0%, rgba(212,178,116,0.07) 40%, rgba(10,10,10,0) 70%)",
        opacity: souffle,
      }} />
      {/* Poussières d'or qui montent lentement */}
      {POUSSIERES.map((p, i) => {
        const y = (((p.y0 - frame * p.vitesse) % 1920) + 1920) % 1920;
        const x = p.x + Math.sin(frame / 40 + p.phase) * p.derive;
        const o = p.eclat * (0.6 + 0.4 * Math.sin(frame / 9 + p.phase));
        return (
          <div key={i} style={{
            position: "absolute", left: x, top: y, width: p.taille, height: p.taille, borderRadius: "50%",
            background: "radial-gradient(circle, rgba(246,226,180,1) 0%, rgba(212,178,116,0.6) 45%, rgba(212,178,116,0) 70%)",
            opacity: o,
          }} />
        );
      })}

      {/* En-tête */}
      <div style={{ ...bloc(226), ...capitales, fontWeight: 600, fontSize: 24, letterSpacing: 10, color: CHAMPAGNE, opacity: entre(frame, 0, 10) }}>
        Goldeals Club
      </div>
      <div style={{ ...bloc(262), height: 140, display: "flex", justifyContent: "center", alignItems: "flex-end", transform: `scale(${pulsTitre})` }}>
        {lettres.map((c, i) => (
          <span key={i} style={{
            display: "inline-block", fontFamily: SERIF, fontWeight: 700, fontSize: 140, lineHeight: 1, margin: "0 6px",
            background: OR_TEXTE, WebkitBackgroundClip: "text", backgroundClip: "text", color: "transparent", WebkitTextFillColor: "transparent",
            ...lettre(i),
          }}>{c}</span>
        ))}
      </div>
      <div style={{ ...bloc(414), height: 56, display: "flex", alignItems: "center", justifyContent: "center", gap: 22 }}>
        <div style={{ width: 92 * filets, height: 3, background: `linear-gradient(90deg, rgba(212,178,116,0), ${CHAMPAGNE})` }} />
        <span style={{
          ...capitales, fontWeight: 700, fontSize: 50, lineHeight: 1, color: IVOIRE, opacity: duJour,
          letterSpacing: 14 + 40 * (1 - duJour), paddingLeft: 14 + 40 * (1 - duJour),
        }}>Du jour</span>
        <div style={{ width: 92 * filets, height: 3, background: `linear-gradient(90deg, ${CHAMPAGNE}, rgba(212,178,116,0))` }} />
      </div>
      <div style={{ ...bloc(474), ...capitales, fontWeight: 600, fontSize: 26, letterSpacing: 8, color: CHAMPAGNE, opacity: entre(frame, 18, 30) }}>
        {date}
      </div>

      {/* Ombre au sol, qui s'élargit quand le produit redescend */}
      <div style={{
        position: "absolute", left: CX - 330, top: 852, width: 660, height: 46, borderRadius: "50%",
        background: "radial-gradient(ellipse at center, rgba(0,0,0,0.85) 0%, rgba(0,0,0,0) 70%)",
        transform: `scaleX(${0.9 - 0.08 * flotte})`, opacity: arrivee,
      }} />
      {/* Produit, avec un reflet qui le traverse */}
      <div style={{
        position: "absolute", top: 512, left: SAFE.left, width: LARGEUR, height: 360,
        display: "flex", alignItems: "center", justifyContent: "center", opacity: arrivee,
        transform: `translateY(${(1 - arrivee) * 50 - 8 * flotte}px) scale(${(0.86 + 0.14 * arrivee) * zoom}) rotate(${0.8 * Math.sin((frame / (MESURE * 2)) * Math.PI * 2 + 0.6)}deg)`,
      }}>
        <div style={{ position: "relative", width: LARGEUR, height: 360, display: "flex" }}>
          <Img src={d.imageUrl} style={{ width: LARGEUR, height: 360, objectFit: "contain" }} />
          <div style={{
            position: "absolute", inset: 0, pointerEvents: "none", mixBlendMode: "screen",
            background: `linear-gradient(105deg, rgba(255,255,255,0) ${r * 100 - 16}%, rgba(255,244,220,0.45) ${r * 100}%, rgba(255,255,255,0) ${r * 100 + 16}%)`,
            WebkitMaskImage: `url(${d.imageUrl})`, maskImage: `url(${d.imageUrl})`,
            WebkitMaskSize: "contain", maskSize: "contain", WebkitMaskRepeat: "no-repeat", maskRepeat: "no-repeat",
            WebkitMaskPosition: "center", maskPosition: "center",
          }} />
        </div>
      </div>

      {/* Remise : compteur, frappe, pulsation */}
      <div style={{
        position: "absolute", left: CX - 300, top: 900, width: 600, height: 150, borderRadius: "50%",
        background: "radial-gradient(ellipse at center, rgba(233,196,120,0.30) 0%, rgba(233,196,120,0) 70%)", opacity: Math.min(1, halo) * compte,
      }} />
      <div style={{ ...bloc(880), height: 166, display: "flex", justifyContent: "center", alignItems: "center", opacity: entre(frame, 12, 18, Easing.linear) }}>
        <span style={{
          display: "inline-block", fontFamily: SERIF, fontWeight: 700, fontSize: 166, lineHeight: 1, letterSpacing: 2,
          background: OR_TEXTE, WebkitBackgroundClip: "text", backgroundClip: "text", color: "transparent", WebkitTextFillColor: "transparent",
          transform: `scale(${pulsRemise})`, filter: `drop-shadow(0 0 ${14 + 26 * frappe}px rgba(233,196,120,${0.3 + 0.4 * frappe}))`,
        }}>−{valeur} %</span>
      </div>

      {/* Prix */}
      <div style={{ ...bloc(1052), height: 76, display: "flex", alignItems: "baseline", justifyContent: "center", gap: 22 }}>
        <span style={{ fontFamily: SANS, fontWeight: 700, fontSize: 70, lineHeight: 1, opacity: prixIn, transform: `translateX(${(1 - prixIn) * -70}px)`, display: "inline-block" }}>
          {prix(d.salePrice)}
        </span>
        {d.originalPrice > d.salePrice && (
          <span style={{ fontFamily: SANS, fontWeight: 500, fontSize: 36, lineHeight: 1, color: GRIS, opacity: ancienIn, whiteSpace: "nowrap" }}>
            au lieu de{" "}
            <span style={{ position: "relative", display: "inline-block" }}>
              {prix(d.originalPrice)}
              <span style={{ position: "absolute", left: -4, top: "54%", height: 3, width: `calc(${barre * 100}% + ${8 * barre}px)`, background: "#e0705a", borderRadius: 2 }} />
            </span>
          </span>
        )}
      </div>

      {/* Article et boutique */}
      <div style={{
        ...bloc(1140), fontFamily: SERIF, fontWeight: 600, fontSize: tailleTitre, lineHeight: 1.2, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis",
        opacity: titreIn, transform: `translateY(${(1 - titreIn) * 20}px)`,
      }}>
        {d.title}
      </div>
      {boutique && (
        <div style={{ ...bloc(1196), ...capitales, fontWeight: 600, fontSize: 28, lineHeight: 1.15, letterSpacing: 4, color: GRIS, opacity: boutiqueIn }}>
          chez <span style={{ color: IVOIRE }}>{boutique}</span>
        </div>
      )}

      {/* Garanties */}
      <div style={{ ...bloc(1240), height: 48, display: "flex", justifyContent: "center", gap: 16 }}>
        {["Boutique officielle", "Prix vérifié"].map((t, i) => (
          <div key={t} style={{
            display: "flex", alignItems: "center", gap: 10, padding: "0 20px", height: 48, borderRadius: 24,
            border: `2px solid rgba(212,178,116,0.75)`, background: "rgba(212,178,116,0.10)",
            ...capitales, fontWeight: 600, fontSize: 24, letterSpacing: 2, color: IVOIRE, ...puce(58 + i * 6),
          }}>
            <Coche />{t}
          </div>
        ))}
      </div>

      {/* Bouton « Lien en bio », qui bat la mesure */}
      <div style={{ ...bloc(1304), height: 74, display: "flex", justifyContent: "center" }}>
        <div style={{
          position: "relative", overflow: "hidden", display: "flex", alignItems: "center", gap: 18, height: 74, padding: "0 46px", borderRadius: 37,
          background: OR_BOUTON, color: "#151006", boxShadow: `0 0 ${18 + 22 * battement}px rgba(233,196,120,${0.35 + 0.35 * battement})`,
          ...capitales, fontWeight: 700, fontSize: 36, letterSpacing: 5,
          opacity: entre(frame, 70, 76, Easing.linear), transform: `scale(${(0.6 + 0.4 * boutonIn) * pulsBouton})`,
        }}>
          <span>Lien en bio</span>
          <span style={{ display: "inline-block", letterSpacing: 0, transform: `translateX(${fleche}px)` }}>→</span>
          <div style={{
            position: "absolute", inset: 0, pointerEvents: "none",
            background: `linear-gradient(105deg, rgba(255,255,255,0) ${eclatBouton * 100 - 14}%, rgba(255,255,255,0.55) ${eclatBouton * 100}%, rgba(255,255,255,0) ${eclatBouton * 100 + 14}%)`,
          }} />
        </div>
      </div>

      {/* Preuve : sélection parmi N promos vérifiées */}
      {nb > 0 && (
        <div style={{ ...bloc(1392), fontFamily: SANS, fontWeight: 500, fontSize: 28, lineHeight: 1.15, color: GRIS, opacity: noteIn }}>
          Repérée parmi <span style={{ color: CHAMPAGNE, fontWeight: 700 }}>{nbAff.toLocaleString("fr-FR")}</span> promos vérifiées
        </div>
      )}
    </AbsoluteFill>
  );
};
