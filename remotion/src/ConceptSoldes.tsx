/**
 * Vidéo « concept » des soldes d'hiver (demande de Goldy, 26/12/2026) : Goldeals Club cherche
 * les meilleures affaires pour toi, chez ses boutiques partenaires. Une vraie offre par
 * partenaire (logo officiel de la boutique, photo, prix vérifié sur sa page le jour du rendu).
 *
 * Style « zara » des vidéos quotidiennes (papier, encre, Playfair Display + Inter), mouvements
 * lents et sans rebond : pas d'effet qui « saute ». 1080 × 1920, 30 i/s, 26 s.
 * Le texte important reste entre y = 250 et y = 1500 (hors interface TikTok / Reels).
 *
 * Données : props fabriquées par scripts/generate-concept.mjs.
 */
import React from "react";
import { AbsoluteFill, Easing, Img, Sequence, cancelRender, continueRender, delayRender, interpolate, staticFile, useCurrentFrame } from "remotion";
import { STYLES } from "./lib/styles"; // charge aussi les polices embarquées (droites)

// Playfair Display italique (« pour toi. », « sans chercher. ») : vraie italique embarquée,
// pas une italique simulée par le navigateur.
if (typeof document !== "undefined" && typeof FontFace !== "undefined") {
  const handle = delayRender("Playfair Display italique");
  new FontFace("Playfair Display", `url(${staticFile("fonts/playfair-display-latin-500-italic.woff2")}) format("woff2")`, { weight: "500", style: "italic" })
    .load()
    .then((face) => { document.fonts.add(face); continueRender(handle); })
    .catch((err) => cancelRender(err));
}

const Z = STYLES.zara;
const PAPER = Z.paper;
const PAPER_DEEP = Z.paperDeep;
const INK = Z.ink;
const TAUPE = Z.accent;
const SERIF = "Playfair Display";
const SANS = "Inter";

export type ConceptDeal = {
  title: string;
  brand: string;
  merchant: string; // nom affiché : « JD Sports »
  merchantLogo: string; // data URI du logo officiel
  logoCarre?: boolean; // logo presque carré (JD Sports, PUMA) : affiché plus haut
  logoEchelle?: number; // logo dont le nom est petit dans le dessin (Blue Tomato) : agrandi
  imageUrl: string; // data URI de la photo détourée
  salePrice: number;
  originalPrice: number;
  discountPercent: number;
};

export type ConceptSoldesProps = {
  mode: "avant" | "pendant";
  deals: ConceptDeal[];
  logos: Array<{ src: string; carre?: boolean; echelle?: number }>; // logos du mur des partenaires
  nbBoutiques: number;
  nbOffres: number;
};

// ── Minutage (images) ───────────────────────────────────────────
export const CONCEPT = { hook: 78, concept: 96, deal: 84, trust: 84, outro: 102, nbDeals: 5 };
export const conceptFrames = (n = CONCEPT.nbDeals) => CONCEPT.hook + CONCEPT.concept + n * CONCEPT.deal + CONCEPT.trust + CONCEPT.outro;
/** Débuts de scène, pour placer les bruitages au mixage (scripts/generate-concept.mjs). */
export const conceptCuts = (n = CONCEPT.nbDeals) => {
  const cuts = [CONCEPT.hook, CONCEPT.hook + CONCEPT.concept];
  for (let i = 1; i <= n; i++) cuts.push(CONCEPT.hook + CONCEPT.concept + i * CONCEPT.deal);
  cuts.push(cuts[cuts.length - 1] + CONCEPT.trust);
  return cuts;
};

const ease = Easing.bezier(0.22, 1, 0.36, 1); // sortie douce, sans dépassement
/** 0 → 1 entre `debut` et `debut + duree` images. */
const entree = (frame: number, debut: number, duree = 18) =>
  interpolate(frame, [debut, debut + duree], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: ease });
/** Fondu de sortie sur les `duree` dernières images d'une scène de `longueur` images. */
const sortie = (frame: number, longueur: number, duree = 8) =>
  interpolate(frame, [longueur - duree, longueur], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });

/** Image en data URI ou fichier de public/ (copié là par scripts/generate-concept.mjs). */
const fichier = (src: string) => (src.startsWith("data:") || src.startsWith("http") ? src : staticFile(src));

const euros = (v: number) => {
  const s = (Math.round(v * 100) / 100).toFixed(2).replace(".", ",");
  return `${s.endsWith(",00") ? s.slice(0, -3) : s}\u00a0€`;
};

const Fond: React.FC<{ sombre?: boolean; children: React.ReactNode }> = ({ sombre, children }) => (
  <AbsoluteFill style={{ background: sombre ? INK : `linear-gradient(180deg, ${PAPER} 0%, ${PAPER} 55%, ${PAPER_DEEP} 100%)` }}>
    {children}
  </AbsoluteFill>
);

const Surtitre: React.FC<{ texte: string; couleur?: string; style?: React.CSSProperties }> = ({ texte, couleur = TAUPE, style }) => (
  <div style={{ fontFamily: SANS, fontWeight: 600, fontSize: 28, letterSpacing: 9, textTransform: "uppercase", color: couleur, ...style }}>
    {texte}
  </div>
);

/** Ligne de titre qui monte doucement en fondu. */
const Ligne: React.FC<{ frame: number; debut: number; children: React.ReactNode; style?: React.CSSProperties }> = ({ frame, debut, children, style }) => {
  const p = entree(frame, debut, 20);
  return (
    <div style={{ opacity: p, transform: `translateY(${Math.round((1 - p) * 34)}px)`, ...style }}>{children}</div>
  );
};

// ── 1. Accroche ─────────────────────────────────────────────────
const Accroche: React.FC<{ mode: ConceptSoldesProps["mode"] }> = ({ mode }) => {
  const f = useCurrentFrame();
  const filet = entree(f, 26, 26);
  return (
    <Fond>
      <AbsoluteFill style={{ opacity: sortie(f, CONCEPT.hook), padding: "0 96px", justifyContent: "center" }}>
        <Ligne frame={f} debut={0}><Surtitre texte="Goldeals Club" /></Ligne>
        <div style={{ height: 40 }} />
        {["Tu cherches", "les meilleures", "affaires", "des soldes ?"].map((l, i) => (
          <Ligne key={i} frame={f} debut={6 + i * 6}>
            <div style={{ fontFamily: SERIF, fontWeight: 500, fontStyle: i === 3 ? "italic" : "normal", fontSize: 124, lineHeight: 1.06,
              letterSpacing: -2, color: INK, whiteSpace: "nowrap" }}>{l}</div>
          </Ligne>
        ))}
        <div style={{ height: 56 }} />
        <div style={{ height: 3, width: Math.round(360 * filet), background: INK }} />
      </AbsoluteFill>
    </Fond>
  );
};

// ── 2. Le concept + mur des partenaires ─────────────────────────
const Concept: React.FC<{ logos: ConceptSoldesProps["logos"]; nbBoutiques: number; nbOffres: number }> = ({ logos, nbBoutiques, nbOffres }) => {
  const f = useCurrentFrame();
  const mur = logos.slice(0, 9);
  return (
    <Fond>
      <AbsoluteFill style={{ opacity: entree(f, 0, 10) * sortie(f, CONCEPT.concept), padding: "300px 96px 0" }}>
        <Ligne frame={f} debut={2}>
          <div style={{ fontFamily: SERIF, fontWeight: 500, fontSize: 124, lineHeight: 1.04, letterSpacing: -2, color: INK }}>On les trouve</div>
        </Ligne>
        <Ligne frame={f} debut={9}>
          <div style={{ fontFamily: SERIF, fontWeight: 500, fontStyle: "italic", fontSize: 124, lineHeight: 1.04, letterSpacing: -2, color: INK }}>pour toi.</div>
        </Ligne>
        <Ligne frame={f} debut={18} style={{ marginTop: 44 }}>
          <div style={{ fontFamily: SANS, fontWeight: 400, fontSize: 42, lineHeight: 1.35, color: INK, opacity: 0.78 }}>
            {nbOffres.toLocaleString("fr-FR").replace(/\u202f/g, "\u00a0")} promos de {nbBoutiques} boutiques partenaires,
            vérifiées chaque nuit.
          </div>
        </Ligne>
        <div style={{ marginTop: 84, display: "grid", gridTemplateColumns: "repeat(3, 1fr)", rowGap: 54, columnGap: 36, alignItems: "center" }}>
          {mur.map((logo, i) => {
            const p = entree(f, 28 + i * 4, 16);
            return (
              <div key={i} style={{ height: 92, display: "flex", alignItems: "center", justifyContent: "center", opacity: p, transform: `translateY(${Math.round((1 - p) * 18)}px)` }}>
                <Img src={fichier(logo.src)} style={{ height: (logo.carre ? 84 : 58) * (logo.echelle || 1), width: "auto", maxWidth: 260, objectFit: "contain" }} />
              </div>
            );
          })}
        </div>
      </AbsoluteFill>
    </Fond>
  );
};

// ── 3. Une offre chez un partenaire ─────────────────────────────
const Offre: React.FC<{ deal: ConceptDeal; index: number; total: number }> = ({ deal, index, total }) => {
  const f = useCurrentFrame();
  const L = CONCEPT.deal;
  const photo = entree(f, 4, 24);
  const prix = entree(f, 16, 18);
  const pct = Math.round(deal.discountPercent);
  return (
    <Fond>
      <AbsoluteFill style={{ opacity: entree(f, 0, 8) * sortie(f, L) }}>
        {/* En-tête : chez [logo]  ·  1/5 */}
        <div style={{ position: "absolute", top: 250, left: 96, right: 96, display: "flex", alignItems: "center", justifyContent: "space-between",
          opacity: entree(f, 0, 14) }}>
          <div style={{ display: "flex", alignItems: "center", gap: 26 }}>
            <span style={{ fontFamily: SERIF, fontStyle: "italic", fontSize: 54, color: INK }}>chez</span>
            <Img src={fichier(deal.merchantLogo)} style={{ height: (deal.logoCarre ? 104 : 72) * (deal.logoEchelle || 1), width: "auto", maxWidth: 440, objectFit: "contain" }} />
          </div>
          <span style={{ fontFamily: SANS, fontWeight: 500, fontSize: 30, letterSpacing: 4, color: TAUPE }}>{index + 1}/{total}</span>
        </div>
        <div style={{ position: "absolute", top: 372, left: 96, right: 96, height: 2, background: INK, opacity: 0.12 }} />

        {/* Photo détourée, posée sur une ombre douce */}
        <div style={{ position: "absolute", left: 90, right: 90, top: 420, height: 720, display: "flex", alignItems: "center", justifyContent: "center" }}>
          <div style={{ position: "absolute", bottom: 26, width: 620, height: 70, borderRadius: "50%",
            background: "radial-gradient(ellipse at center, rgba(26,26,26,0.20) 0%, rgba(26,26,26,0) 70%)", opacity: photo }} />
          <Img src={fichier(deal.imageUrl)} style={{ maxWidth: "100%", maxHeight: "100%", objectFit: "contain", opacity: photo,
            transform: `translateY(${Math.round((1 - photo) * 40)}px) scale(${(0.97 + 0.03 * photo).toFixed(3)})` }} />
        </div>

        {/* Article */}
        <div style={{ position: "absolute", top: 1176, left: 96, right: 96, opacity: entree(f, 10, 16) }}>
          <Surtitre texte={deal.brand} couleur={INK} style={{ fontSize: 30, letterSpacing: 6 }} />
          <div style={{ marginTop: 14, fontFamily: SANS, fontWeight: 400, fontSize: 40, lineHeight: 1.25, color: INK, opacity: 0.8,
            display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>
            {deal.title}
          </div>
        </div>

        {/* Prix */}
        <div style={{ position: "absolute", top: 1338, left: 96, right: 96, display: "flex", alignItems: "baseline", gap: 30,
          opacity: prix, transform: `translateY(${Math.round((1 - prix) * 24)}px)` }}>
          <span style={{ fontFamily: SERIF, fontWeight: 600, fontSize: 132, lineHeight: 1, letterSpacing: -3, color: INK }}>{euros(deal.salePrice)}</span>
          <span style={{ fontFamily: SANS, fontWeight: 400, fontSize: 44, color: INK, opacity: 0.45, textDecoration: "line-through", textDecorationThickness: 3 }}>
            {euros(deal.originalPrice)}
          </span>
          <span style={{ marginLeft: "auto", alignSelf: "center", background: INK, color: PAPER, fontFamily: SANS, fontWeight: 700, fontSize: 40,
            padding: "14px 24px", borderRadius: 999 }}>-{pct}&nbsp;%</span>
        </div>
      </AbsoluteFill>
    </Fond>
  );
};

// ── 4. Pourquoi nous faire confiance ────────────────────────────
const Confiance: React.FC = () => {
  const f = useCurrentFrame();
  const points = ["Prix vérifiés chaque nuit", "Boutiques partenaires contrôlées", "Les vraies remises, sans faux codes"];
  return (
    <Fond sombre>
      <AbsoluteFill style={{ opacity: entree(f, 0, 10) * sortie(f, CONCEPT.trust), padding: "0 96px", justifyContent: "center" }}>
        <Ligne frame={f} debut={2}>
          <div style={{ fontFamily: SERIF, fontWeight: 500, fontSize: 108, lineHeight: 1.06, letterSpacing: -2, color: PAPER }}>Le bon prix,</div>
        </Ligne>
        <Ligne frame={f} debut={8}>
          <div style={{ fontFamily: SERIF, fontWeight: 500, fontStyle: "italic", fontSize: 108, lineHeight: 1.06, letterSpacing: -2, color: PAPER }}>sans chercher.</div>
        </Ligne>
        <div style={{ height: 70 }} />
        {points.map((t, i) => (
          <Ligne key={i} frame={f} debut={20 + i * 8} style={{ display: "flex", alignItems: "center", gap: 28, marginBottom: 34 }}>
            <svg width="44" height="44" viewBox="0 0 24 24"><path d="M4 12.5l5 5L20 6.5" fill="none" stroke={PAPER} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
            <span style={{ fontFamily: SANS, fontWeight: 400, fontSize: 44, color: PAPER, opacity: 0.88 }}>{t}</span>
          </Ligne>
        ))}
      </AbsoluteFill>
    </Fond>
  );
};

// ── 5. Fin : rendez-vous des soldes ─────────────────────────────
const Fin: React.FC<{ mode: ConceptSoldesProps["mode"] }> = ({ mode }) => {
  const f = useCurrentFrame();
  return (
    <Fond>
      <AbsoluteFill style={{ opacity: entree(f, 0, 10), alignItems: "center", textAlign: "center", padding: "0 80px" }}>
        <Ligne frame={f} debut={0} style={{ marginTop: 420 }}>
          {/* Logo du site : seul le mot GOLDEALS CLUB (zone 129-670 × 222-276 de logo.png), agrandi. */}
          <div style={{ width: 649, height: 65, overflow: "hidden", position: "relative" }}>
            <Img src={staticFile("logo.png")} style={{ position: "absolute", width: 960, height: 614, left: -155, top: -266, mixBlendMode: "multiply" }} />
          </div>
        </Ligne>
        <Ligne frame={f} debut={8} style={{ marginTop: 110 }}>
          <div style={{ fontFamily: SERIF, fontWeight: 500, fontSize: 116, lineHeight: 1.05, letterSpacing: -2, color: INK }}>
            {mode === "pendant" ? "Les soldes," : "Soldes d'hiver"}
          </div>
          <div style={{ fontFamily: SERIF, fontWeight: 500, fontStyle: "italic", fontSize: 116, lineHeight: 1.05, letterSpacing: -2, color: INK }}>
            {mode === "pendant" ? "c'est maintenant." : "le 6 janvier."}
          </div>
        </Ligne>
        <Ligne frame={f} debut={16} style={{ marginTop: 30 }}>
          <div style={{ fontFamily: SANS, fontWeight: 400, fontSize: 40, color: INK, opacity: 0.7 }}>
            {mode === "pendant" ? "Jusqu'au 2 février" : "Mercredi, dès 8 h"}
          </div>
        </Ligne>
        <Ligne frame={f} debut={26} style={{ marginTop: 80 }}>
          <div style={{ fontFamily: SANS, fontWeight: 600, fontSize: 56, letterSpacing: 1, color: INK, borderBottom: `3px solid ${INK}`, paddingBottom: 10 }}>
            goldealsclub.com
          </div>
        </Ligne>
        <Ligne frame={f} debut={34} style={{ marginTop: 30 }}>
          <Surtitre texte="Active les alertes · lien en bio" style={{ fontSize: 26, letterSpacing: 6 }} />
        </Ligne>
      </AbsoluteFill>
    </Fond>
  );
};

export const ConceptSoldes: React.FC<ConceptSoldesProps> = ({ mode, deals, logos, nbBoutiques, nbOffres }) => {
  const debutOffres = CONCEPT.hook + CONCEPT.concept;
  const debutConfiance = debutOffres + deals.length * CONCEPT.deal;
  return (
    <AbsoluteFill style={{ background: PAPER }}>
      <Sequence durationInFrames={CONCEPT.hook}><Accroche mode={mode} /></Sequence>
      <Sequence from={CONCEPT.hook} durationInFrames={CONCEPT.concept}>
        <Concept logos={logos} nbBoutiques={nbBoutiques} nbOffres={nbOffres} />
      </Sequence>
      {deals.map((d, i) => (
        <Sequence key={i} from={debutOffres + i * CONCEPT.deal} durationInFrames={CONCEPT.deal}>
          <Offre deal={d} index={i} total={deals.length} />
        </Sequence>
      ))}
      <Sequence from={debutConfiance} durationInFrames={CONCEPT.trust}><Confiance /></Sequence>
      <Sequence from={debutConfiance + CONCEPT.trust} durationInFrames={CONCEPT.outro}><Fin mode={mode} /></Sequence>
    </AbsoluteFill>
  );
};
