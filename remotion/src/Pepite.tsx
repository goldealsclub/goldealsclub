/**
 * « Pépite du jour » (17/12/2026, 5e version, direction « grande enseigne ») : codes des
 * vidéos produit de Nike, Apple ou Zara — aplats noir et blanc, une seule couleur d'accent,
 * grande typographie grotesque (Inter Black) mariée à un italique serif (Playfair) pour
 * « du jour », textes qui sortent d'un masque, coupes franches sur le temps. Pas de dégradé
 * doré, pas de halo, pas de paillettes.
 *
 * 4 plans, calés sur la musique (120 BPM : 1 temps = 15 images) :
 *   A   0–30  « PÉPITE du jour » plein écran (l'accroche)
 *   B  30–90  le produit entre, marque et modèle
 *   C  90–135 fond clair : la remise défile comme un compteur, prix, économie
 *   D 135–240 récapitulatif lisible + bouton « Lien en bio » (sert aussi de couverture)
 * 240 images = 8 s = 4 mesures : la vidéo boucle en rythme avec sa musique.
 */
import React from "react";
import { AbsoluteFill, Img, Easing, cancelRender, continueRender, delayRender, interpolate, staticFile, useCurrentFrame } from "remotion";
import { deals, nbPromos } from "./data";
import { LayoutQA, SAFE_ZONE as SAFE } from "./lib/LayoutQA";

export const PEPITE_FRAMES = 240;
const BEAT = 15;
const PLANS = { B: 30, C: 90, D: 135 };

const FONTS = [
  { family: "Inter", weight: "500", style: "normal", file: "inter-latin-500-normal.woff2" },
  { family: "Inter", weight: "600", style: "normal", file: "inter-latin-600-normal.woff2" },
  { family: "Inter", weight: "700", style: "normal", file: "inter-latin-700-normal.woff2" },
  { family: "Inter", weight: "800", style: "normal", file: "inter-latin-800-normal.woff2" },
  { family: "Inter", weight: "900", style: "normal", file: "inter-latin-900-normal.woff2" },
  { family: "Playfair Display", weight: "500", style: "italic", file: "playfair-display-latin-500-italic.woff2" },
];
if (typeof document !== "undefined" && typeof FontFace !== "undefined") {
  const handle = delayRender("Polices de la pépite");
  Promise.all(FONTS.map(async ({ family, weight, style, file }) => {
    const face = new FontFace(family, `url(${staticFile(`fonts/${file}`)}) format("woff2")`, { weight, style });
    document.fonts.add(await face.load());
  })).then(() => continueRender(handle)).catch((err) => cancelRender(err));
}

const NOIR = "#0b0b0b";
const CLAIR = "#f2f0eb";
const BLANC = "#ffffff";
const OR = "#c9a86a"; // l'unique accent, en aplat (rappel du logo)
const OR_FONCE = "#9c7a3c"; // le même accent, lisible sur fond clair
const GRIS = "rgba(255,255,255,0.66)";
const GRIS_FONCE = "rgba(11,11,11,0.55)";
const SANS = "Inter";
const SERIF = "Playfair Display";

const CX = (SAFE.left + SAFE.right) / 2;
const LARGEUR = SAFE.right - SAFE.left;

const prix = (n: number) =>
  `${Number(n).toLocaleString("fr-FR", { minimumFractionDigits: Number.isInteger(Number(n)) ? 0 : 2, maximumFractionDigits: 2 })} €`;
const expo = Easing.bezier(0.16, 1, 0.3, 1);
const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
const entre = (frame: number, a: number, b: number, easing = expo) => interpolate(frame, [a, b], [0, 1], { ...clamp, easing });
const MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];

/** Texte qui sort d'un masque, par le bas (codes des grandes marques). */
const Masque: React.FC<{ frame: number; debut: number; duree?: number; style?: React.CSSProperties; children: React.ReactNode }> = ({ frame, debut, duree = 12, style, children }) => {
  const p = entre(frame, debut, debut + duree);
  return (
    <div style={{ overflow: "hidden", ...style }}>
      <div style={{ transform: `translateY(${(1 - p) * 105}%)` }}>{children}</div>
    </div>
  );
};

/** Remise qui défile comme un compteur mécanique, chiffre par chiffre. */
const Compteur: React.FC<{ frame: number; debut: number; texte: string; taille: number; couleur: string }> = ({ frame, debut, texte, taille, couleur }) => {
  let rang = 0;
  return (
    <div style={{ display: "flex", justifyContent: "center", fontFamily: SANS, fontWeight: 900, fontSize: taille, lineHeight: `${taille}px`, letterSpacing: -taille * 0.03, color: couleur, fontVariantNumeric: "tabular-nums" }}>
      {texte.split("").map((c, i) => {
        if (!/\d/.test(c)) return <span key={i} style={{ height: taille, opacity: entre(frame, debut, debut + 6, Easing.linear) }}>{c}</span>;
        const k = rang++;
        const cible = 10 + Number(c);
        const p = entre(frame, debut, debut + 18 + 5 * k);
        if (p >= 0.999) return <span key={i} style={{ display: "inline-block", height: taille }}>{c}</span>;
        return (
          <span key={i} style={{ display: "inline-block", height: taille, overflow: "hidden" }}>
            <span style={{ display: "block", transform: `translateY(${-p * cible * taille}px)`, filter: `blur(${(1 - p) * 4}px)` }}>
              {Array.from({ length: 20 }, (_, j) => <span key={j} style={{ display: "block", height: taille }}>{j % 10}</span>)}
            </span>
          </span>
        );
      })}
    </div>
  );
};

/** « PÉPITE du jour » : grotesque noire + italique serif dorée. */
const Signature: React.FC<{ taille: number; clair?: boolean }> = ({ taille, clair }) => (
  <span style={{ whiteSpace: "nowrap" }}>
    <span style={{ fontFamily: SANS, fontWeight: 900, fontSize: taille, letterSpacing: -taille * 0.02, color: clair ? NOIR : BLANC }}>PÉPITE</span>
    <span style={{ fontFamily: SERIF, fontStyle: "italic", fontWeight: 500, fontSize: taille * 1.1, color: clair ? OR_FONCE : OR, marginLeft: taille * 0.28 }}>du jour</span>
  </span>
);

const Coche: React.FC<{ couleur: string; taille?: number }> = ({ couleur, taille = 30 }) => (
  <svg width={taille} height={taille} viewBox="0 0 24 24" style={{ flex: "none" }}>
    <path d="M4 12.5l5 5L20 6.5" fill="none" stroke={couleur} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export const Pepite: React.FC = () => {
  const frame = useCurrentFrame();
  const d = deals[0];
  if (!d) return <AbsoluteFill style={{ background: NOIR }} />;
  const remise = d.originalPrice > d.salePrice ? Math.round((1 - d.salePrice / d.originalPrice) * 100) : Math.round(d.discountPercent || 0);
  const economie = d.originalPrice > d.salePrice ? d.originalPrice - d.salePrice : 0;
  const now = new Date();
  const date = `${now.getDate()} ${MOIS[now.getMonth()]}`.toUpperCase();
  const boutique = (d.merchant || "").replace(/\s+(FR|EU|BE)$/i, "");
  const marque = (d.brand || "").trim();
  const modele = marque ? d.title.replace(new RegExp(marque.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i"), "").replace(/\s{2,}/g, " ").trim() : d.title;
  const nb = Math.floor((nbPromos || 0) / 100) * 100;
  const tailleMarque = Math.min(120, Math.floor(850 / Math.max(1, marque.length * 0.7)));
  const tailleModele = Math.min(46, Math.floor(850 / Math.max(1, modele.length * 0.52)));
  const titreFin = marque ? `${marque} · ${modele}` : d.title;
  const tailleTitreFin = Math.min(40, Math.floor(850 / Math.max(1, titreFin.length * 0.53)));

  const plan = frame < PLANS.B ? "A" : frame < PLANS.C ? "B" : frame < PLANS.D ? "C" : "D";
  const fond = plan === "C" ? CLAIR : NOIR;
  // Battement du bouton et de la flèche sur chaque temps (plan D).
  const depuisTemps = frame >= PLANS.D + 30 ? (frame - PLANS.D) % BEAT : BEAT;
  const battement = frame >= PLANS.D + 30 ? Math.exp(-depuisTemps / 4) : 0;

  const centre = (top: number): React.CSSProperties => ({ position: "absolute", top, left: SAFE.left, width: LARGEUR, textAlign: "center" });
  const enTete = (clair = false) => (
    <div style={{ ...centre(226), lineHeight: 1.15 }}>
      <Signature taille={44} clair={clair} />
    </div>
  );

  return (
    <AbsoluteFill style={{ background: fond, color: BLANC, overflow: "hidden" }}>
      <LayoutQA checkpoints={[{ frame: 80, scene: "produit" }, { frame: 128, scene: "remise" }, { frame: 215, scene: "fin" }]} fonts={[SANS, SERIF]} />

      {/* ---------------- A : l'accroche, « PÉPITE du jour » plein écran ---------------- */}
      {plan === "A" && (
        <>
          <Masque frame={frame} debut={0} style={{ ...centre(560) }}>
            <div style={{ fontFamily: SANS, fontWeight: 700, fontSize: 28, letterSpacing: 12, color: GRIS, paddingLeft: 12 }}>GOLDEALS CLUB</div>
          </Masque>
          <Masque frame={frame} debut={0} duree={11} style={{ ...centre(612) }}>
            <div style={{ fontFamily: SANS, fontWeight: 900, fontSize: 196, lineHeight: 1.05, letterSpacing: -6, color: BLANC }}>PÉPITE</div>
          </Masque>
          <Masque frame={frame} debut={5} duree={12} style={{ ...centre(814) }}>
            <div style={{ fontFamily: SERIF, fontStyle: "italic", fontWeight: 500, fontSize: 150, lineHeight: 1.15, color: OR }}>du jour</div>
          </Masque>
          <div style={{ position: "absolute", top: 1006, left: CX - 160 * entre(frame, 10, 24), width: 320 * entre(frame, 10, 24), height: 2, background: OR }} />
          <Masque frame={frame} debut={11} style={{ ...centre(1030) }}>
            <div style={{ fontFamily: SANS, fontWeight: 600, fontSize: 32, letterSpacing: 10, color: BLANC, paddingLeft: 10 }}>{date}</div>
          </Masque>
        </>
      )}

      {/* ---------------- B : le produit ---------------- */}
      {plan === "B" && (() => {
        const p = entre(frame, PLANS.B, PLANS.B + 14);
        const t = (frame - PLANS.B) / (PLANS.C - PLANS.B);
        return (
          <>
            <div style={{ position: "absolute", left: CX - 520, top: 650 - 520, width: 1040, height: 1040, borderRadius: "50%", background: "radial-gradient(circle, rgba(255,255,255,0.07) 0%, rgba(255,255,255,0) 65%)" }} />
            {enTete()}
            <div style={{
              position: "absolute", top: 400, left: SAFE.left, width: LARGEUR, height: 480, display: "flex", alignItems: "center", justifyContent: "center",
              transform: `translateX(${(1 - p) * 700 - 18 * t}px) scale(${1 + 0.05 * t})`, filter: `blur(${(1 - p) * 10}px)`,
            }}>
              <Img src={d.imageUrl} style={{ width: LARGEUR, height: 480, objectFit: "contain" }} />
            </div>
            <Masque frame={frame} debut={PLANS.B + 8} style={{ ...centre(930) }}>
              <div style={{ fontFamily: SANS, fontWeight: 900, fontSize: tailleMarque, lineHeight: 1.1, letterSpacing: -tailleMarque * 0.03, textTransform: "uppercase" }}>{marque || "Sélection"}</div>
            </Masque>
            <Masque frame={frame} debut={PLANS.B + 14} style={{ ...centre(1080) }}>
              <div style={{ fontFamily: SANS, fontWeight: 500, fontSize: tailleModele, lineHeight: 1.2, color: GRIS, whiteSpace: "nowrap" }}>{modele}</div>
            </Masque>
            {boutique && (
              <Masque frame={frame} debut={PLANS.B + 20} style={{ ...centre(1150) }}>
                <div style={{ fontFamily: SANS, fontWeight: 600, fontSize: 34, lineHeight: 1.2, color: OR }}>chez {boutique} · boutique officielle</div>
              </Masque>
            )}
          </>
        );
      })()}

      {/* ---------------- C : la remise, sur fond clair ---------------- */}
      {plan === "C" && (
        <>
          {enTete(true)}
          <div style={{ ...centre(560) }}>
            <Compteur frame={frame} debut={PLANS.C} texte={`−${remise}%`} taille={280} couleur={NOIR} />
          </div>
          <Masque frame={frame} debut={PLANS.C + 8} style={{ ...centre(880) }}>
            <div style={{ fontFamily: SANS, fontWeight: 800, fontSize: 130, lineHeight: 1.1, letterSpacing: -3, color: NOIR }}>{prix(d.salePrice)}</div>
          </Masque>
          {d.originalPrice > d.salePrice && (
            <>
              <Masque frame={frame} debut={PLANS.C + 14} style={{ ...centre(1040) }}>
                <div style={{ fontFamily: SANS, fontWeight: 500, fontSize: 52, lineHeight: 1.2, color: GRIS_FONCE }}>
                  au lieu de{" "}
                  <span style={{ position: "relative", display: "inline-block" }}>
                    {prix(d.originalPrice)}
                    <span style={{ position: "absolute", left: -4, top: "55%", height: 4, width: `calc(${entre(frame, PLANS.C + 22, PLANS.C + 34) * 100}% + 8px)`, background: NOIR }} />
                  </span>
                </div>
              </Masque>
              <Masque frame={frame} debut={PLANS.C + 20} style={{ ...centre(1124) }}>
                <div style={{ fontFamily: SANS, fontWeight: 800, fontSize: 44, lineHeight: 1.2, color: OR_FONCE }}>{prix(economie)} d'économie</div>
              </Masque>
            </>
          )}
        </>
      )}

      {/* ---------------- D : le récapitulatif (et la couverture) ---------------- */}
      {plan === "D" && (() => {
        const p = entre(frame, PLANS.D, PLANS.D + 14);
        const t = (frame - PLANS.D) / (PEPITE_FRAMES - PLANS.D);
        const ligne = entre(frame, PLANS.D + 10, PLANS.D + 26);
        const bouton = entre(frame, PLANS.D + 24, PLANS.D + 38);
        return (
          <>
            <div style={{ position: "absolute", left: CX - 480, top: 500 - 480, width: 960, height: 960, borderRadius: "50%", background: "radial-gradient(circle, rgba(255,255,255,0.06) 0%, rgba(255,255,255,0) 65%)" }} />
            {enTete()}
            <div style={{
              position: "absolute", top: 330, left: SAFE.left, width: LARGEUR, height: 360, display: "flex", alignItems: "center", justifyContent: "center",
              opacity: p, transform: `scale(${(1.06 - 0.06 * p) * (1 + 0.03 * t)})`,
            }}>
              <Img src={d.imageUrl} style={{ width: LARGEUR, height: 360, objectFit: "contain" }} />
            </div>
            <Masque frame={frame} debut={PLANS.D + 4} style={{ ...centre(716) }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 36 }}>
                <span style={{ fontFamily: SANS, fontWeight: 900, fontSize: 150, lineHeight: 1.1, letterSpacing: -5 }}>−{remise}%</span>
                <span style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", textAlign: "left" }}>
                  <span style={{ fontFamily: SANS, fontWeight: 800, fontSize: 72, lineHeight: 1.1, letterSpacing: -1.5 }}>{prix(d.salePrice)}</span>
                  {d.originalPrice > d.salePrice && (
                    <span style={{ fontFamily: SANS, fontWeight: 500, fontSize: 36, lineHeight: 1.25, color: GRIS }}>
                      au lieu de <span style={{ textDecoration: "line-through", textDecorationThickness: 3 }}>{prix(d.originalPrice)}</span>
                    </span>
                  )}
                </span>
              </div>
            </Masque>
            <div style={{ position: "absolute", top: 902, left: CX - 300 * ligne, width: 600 * ligne, height: 2, background: OR }} />
            <Masque frame={frame} debut={PLANS.D + 12} style={{ ...centre(930) }}>
              <div style={{ fontFamily: SANS, fontWeight: 600, fontSize: tailleTitreFin, lineHeight: 1.25, whiteSpace: "nowrap" }}>{titreFin}</div>
            </Masque>
            {boutique && (
              <Masque frame={frame} debut={PLANS.D + 16} style={{ ...centre(990) }}>
                <div style={{ fontFamily: SANS, fontWeight: 500, fontSize: 32, lineHeight: 1.25, color: GRIS }}>chez {boutique} · boutique officielle</div>
              </Masque>
            )}
            <Masque frame={frame} debut={PLANS.D + 20} style={{ ...centre(1044) }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 12, fontFamily: SANS, fontWeight: 600, fontSize: 32, lineHeight: 1.25, color: OR }}>
                <Coche couleur={OR} />
                {nb > 0 ? `Prix vérifié parmi ${nb.toLocaleString("fr-FR")} promos` : "Prix vérifié"}
              </div>
            </Masque>
            <div style={{ ...centre(1130), display: "flex", justifyContent: "center", opacity: entre(frame, PLANS.D + 24, PLANS.D + 30, Easing.linear) }}>
              <div style={{
                display: "flex", alignItems: "center", gap: 22, height: 112, padding: "0 70px", borderRadius: 56, background: BLANC, color: NOIR,
                fontFamily: SANS, fontWeight: 900, fontSize: 46, letterSpacing: 3, transform: `translateY(${(1 - bouton) * 40}px) scale(${1 + 0.025 * battement})`,
              }}>
                <span>LIEN EN BIO</span>
                <span style={{ display: "inline-block", letterSpacing: 0, transform: `translateX(${10 * battement}px)` }}>→</span>
              </div>
            </div>
            <Masque frame={frame} debut={PLANS.D + 30} style={{ ...centre(1268) }}>
              <div style={{ fontFamily: SANS, fontWeight: 600, fontSize: 30, lineHeight: 1.25, letterSpacing: 2, color: GRIS }}>goldealsclub.com</div>
            </Masque>
          </>
        );
      })()}
    </AbsoluteFill>
  );
};
