/**
 * Vidéo des soldes avec voix off (demande de Goldy, 26/12/2026) : « Goldeals Club a déniché pour
 * vous… chez JD Sports, cet article à tant… chez Snipes… ». Rythmée : une offre toutes les 3 s
 * environ, chaque scène pousse la précédente, le prix soldé tombe quand la voix le dit.
 *
 * Style « zara » des vidéos quotidiennes (papier, encre, Playfair Display + Inter). Mouvements
 * vifs mais sans rebond ni tremblement. 1080 × 1920, 30 i/s. Texte important entre y = 250 et
 * y = 1500, rien à droite de x = 960 (interface TikTok / Reels).
 *
 * La durée de chaque scène suit la voix : props fabriquées par scripts/generate-concept.mjs.
 */
import React from "react";
import { AbsoluteFill, Easing, Img, Sequence, cancelRender, continueRender, delayRender, interpolate, staticFile, useCurrentFrame } from "remotion";
import { STYLES } from "./lib/styles"; // charge aussi les polices embarquées (droites)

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

export type SoldesDeal = {
  title: string;
  brand: string;
  merchant: string;
  merchantLogo: string;
  logoCarre?: boolean;
  logoEchelle?: number;
  imageUrl: string;
  salePrice: number;
  originalPrice: number;
  discountPercent: number;
  ratio?: number; // hauteur / largeur de la photo détourée
  attache?: { x: number; y: number }; // point d'attache de l'étiquette (relatif à la photo)
  talon?: "gauche" | "droite";
  prixVerifie?: boolean; // prix remisé confirmé sur la page du marchand juste avant le rendu
  sansAncien?: boolean; // 02/01 : prix seul, sans prix barré ni pourcentage (prix de référence non fiable, ex. Puma Caven III)
  variante?: number; // épisode 2 : mise en scène imposée (index de VARIANTES), pour garder celle d'une version déjà validée
  nom?: string; // nom commercial court, sans la marque (« Gazelle Bold », « Sweat à capuche Circular Logo »)
};

export type SoldesScene = { id: string; frames: number; prix?: number }; // prix : image où la voix dit le prix
export type SoldesVoixProps = {
  mode: "avant" | "pendant";
  deals: SoldesDeal[];
  hero: number; // offre montrée dans l'accroche
  montage: Array<{ src: string; brand: string }>;
  nbBoutiques: number;
  nbOffres: number;
  scenes: SoldesScene[]; // accroche, o1…o5, montage, fin
  fondTransparent?: boolean; // pour retoucher une scène seule par-dessus une vidéo déjà faite
};

/** Recouvrement entre deux scènes : la suivante pousse la précédente. */
export const POUSSEE = 7;
export const soldesVoixFrames = (scenes: SoldesScene[]) => scenes.reduce((s, x) => s + x.frames, 0) || 600;

const ease = Easing.bezier(0.22, 1, 0.36, 1);
const p = (frame: number, debut: number, duree: number) =>
  interpolate(frame, [debut, debut + duree], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: ease });
const fichier = (src: string) => (src.startsWith("data:") || src.startsWith("http") ? src : staticFile(src));
const euros = (v: number) => {
  const s = (Math.round(v * 100) / 100).toFixed(2).replace(".", ",");
  return `${s.endsWith(",00") ? s.slice(0, -3) : s}\u00a0€`;
};
const nombre = (n: number) => Math.round(n).toLocaleString("fr-FR").replace(/[\u202f\s]/g, "\u00a0");

/** Fond papier qui entre par la droite en poussant la scène précédente. */
const Scene: React.FC<{ children: React.ReactNode; sombre?: boolean; premiere?: boolean }> = ({ children, sombre, premiere }) => {
  const f = useCurrentFrame();
  const x = premiere ? 0 : (1 - p(f, 0, POUSSEE)) * 1080; // la première scène est déjà là
  return (
    <AbsoluteFill style={{ transform: `translateX(${x.toFixed(1)}px)`,
      background: sombre ? INK : `linear-gradient(180deg, ${PAPER} 0%, ${PAPER} 55%, ${PAPER_DEEP} 100%)`,
      boxShadow: x > 1 ? "-30px 0 60px rgba(0,0,0,0.12)" : "none" }}>
      {children}
    </AbsoluteFill>
  );
};

const Surtitre: React.FC<{ texte: string; style?: React.CSSProperties }> = ({ texte, style }) => (
  <div style={{ fontFamily: SANS, fontWeight: 600, fontSize: 28, letterSpacing: 9, textTransform: "uppercase", color: TAUPE, ...style }}>{texte}</div>
);

/** Texte qui monte vite en fondu. */
const Monte: React.FC<{ f: number; debut: number; children: React.ReactNode; style?: React.CSSProperties }> = ({ f, debut, children, style }) => {
  const k = p(f, debut, 10);
  return <div style={{ opacity: k, transform: `translateY(${Math.round((1 - k) * 40)}px)`, ...style }}>{children}</div>;
};

/** Photo détourée : arrive en se resserrant, puis zoom lent pour garder de la vie. */
const Photo: React.FC<{ src: string; f: number; debut: number; longueur: number; style?: React.CSSProperties }> = ({ src, f, debut, longueur, style }) => {
  const k = p(f, debut, 12);
  const lent = interpolate(f, [debut, Math.max(debut + 1, longueur)], [1, 1.05], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return (
    <div style={{ position: "absolute", display: "flex", alignItems: "center", justifyContent: "center", ...style }}>
      <div style={{ position: "absolute", bottom: 20, width: "70%", height: 70, borderRadius: "50%",
        background: "radial-gradient(ellipse at center, rgba(26,26,26,0.20) 0%, rgba(26,26,26,0) 70%)", opacity: k }} />
      <Img src={fichier(src)} style={{ maxWidth: "100%", maxHeight: "100%", objectFit: "contain", opacity: Math.min(1, k * 1.6),
        transform: `scale(${((1.16 - 0.16 * k) * lent).toFixed(4)})` }} />
    </div>
  );
};

/** Pastille de remise qui « tamponne » (grossit puis se pose, sans rebond). */
const Tampon: React.FC<{ f: number; debut: number; pct: number; taille?: number; style?: React.CSSProperties }> = ({ f, debut, pct, taille = 230, style }) => {
  const k = p(f, debut, 7);
  return (
    <div style={{ position: "absolute", width: taille, height: taille, borderRadius: "50%", background: INK, color: PAPER,
      display: "flex", alignItems: "center", justifyContent: "center", fontFamily: SERIF, fontWeight: 600, fontSize: taille * 0.33,
      letterSpacing: -1, opacity: k, transform: `rotate(-10deg) scale(${(1.7 - 0.7 * k).toFixed(3)})`, boxShadow: "0 18px 40px rgba(0,0,0,0.18)", ...style }}>
      -{Math.round(pct)}&nbsp;%
    </div>
  );
};

// ── Accroche ─────────────────────────────────────────────────────
const Accroche: React.FC<{ mode: SoldesVoixProps["mode"]; deal: SoldesDeal; longueur: number }> = ({ mode, deal, longueur }) => {
  const f = useCurrentFrame();
  const [l1, l2] = mode === "pendant" ? ["C'est les", "soldes !"] : ["Les soldes", "arrivent !"];
  return (
    <Scene premiere>
      <div style={{ position: "absolute", top: 250, left: 96, right: 96 }}>
        <Monte f={f} debut={0}><Surtitre texte="Goldeals Club" /></Monte>
        <Monte f={f} debut={3} style={{ marginTop: 26 }}>
          <div style={{ fontFamily: SERIF, fontWeight: 500, fontSize: 168, lineHeight: 1, letterSpacing: -4, color: INK }}>{l1}</div>
        </Monte>
        <Monte f={f} debut={8}>
          <div style={{ fontFamily: SERIF, fontWeight: 500, fontStyle: "italic", fontSize: 168, lineHeight: 1.05, letterSpacing: -4, color: INK }}>{l2}</div>
        </Monte>
      </div>
      <Photo src={deal.imageUrl} f={f} debut={4} longueur={longueur} style={{ left: 70, right: 70, top: 700, height: 640 }} />
      <Tampon f={f} debut={14} pct={deal.discountPercent} style={{ left: 660, top: 640 }} />
      <Monte f={f} debut={18} style={{ position: "absolute", top: 1390, left: 96, right: 120 }}>
        <div style={{ fontFamily: SANS, fontWeight: 500, fontSize: 44, lineHeight: 1.3, color: INK }}>
          {mode === "pendant" ? "On a déjà déniché les meilleures affaires pour vous." : "On a déjà déniché les meilleures promos pour vous."}
        </div>
      </Monte>
    </Scene>
  );
};

// ── Une offre ────────────────────────────────────────────────────
const Offre: React.FC<{ deal: SoldesDeal; index: number; total: number; longueur: number; prix: number }> = ({ deal, index, total, longueur, prix }) => {
  const f = useCurrentFrame();
  const chute = p(f, prix, 7); // le prix soldé tombe
  const barre = p(f, prix - 2, 6); // l'ancien prix est barré
  return (
    <Scene>
      <div style={{ position: "absolute", top: 250, left: 96, right: 120, display: "flex", alignItems: "center", justifyContent: "space-between",
        opacity: p(f, 2, 8) }}>
        <div style={{ display: "flex", alignItems: "center", gap: 26 }}>
          <span style={{ fontFamily: SERIF, fontStyle: "italic", fontSize: 58, color: INK }}>chez</span>
          <Img src={fichier(deal.merchantLogo)} style={{ height: (deal.logoCarre ? 108 : 76) * (deal.logoEchelle || 1), width: "auto", maxWidth: 460, objectFit: "contain" }} />
        </div>
        <span style={{ fontFamily: SANS, fontWeight: 500, fontSize: 30, letterSpacing: 4, color: TAUPE }}>{index + 1}/{total}</span>
      </div>
      <div style={{ position: "absolute", top: 376, left: 96, right: 120, height: 2, background: INK, opacity: 0.12 }} />

      <Photo src={deal.imageUrl} f={f} debut={3} longueur={longueur} style={{ left: 80, right: 100, top: 410, height: 700 }} />

      <Monte f={f} debut={7} style={{ position: "absolute", top: 1140, left: 96, right: 120 }}>
        <Surtitre texte={deal.brand} style={{ color: INK, fontSize: 30, letterSpacing: 6 }} />
        <div style={{ marginTop: 12, fontFamily: SANS, fontWeight: 400, fontSize: 40, lineHeight: 1.25, color: INK, opacity: 0.8,
          display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>{deal.title}</div>
      </Monte>

      <div style={{ position: "absolute", top: 1300, left: 96, right: 120, height: 150, display: "flex", alignItems: "center", gap: 30 }}>
        <span style={{ fontFamily: SERIF, fontWeight: 600, fontSize: 140, lineHeight: 1, letterSpacing: -3, color: INK, opacity: chute,
          transform: `scale(${(1.45 - 0.45 * chute).toFixed(3)})`, transformOrigin: "left center", display: "inline-block" }}>
          {euros(deal.salePrice)}
        </span>
        <span style={{ position: "relative", fontFamily: SANS, fontWeight: 400, fontSize: chute > 0 ? 44 : 64, color: INK,
          opacity: (0.45 + 0.4 * (1 - chute)) * p(f, 6, 8), whiteSpace: "nowrap" }}>
          {euros(deal.originalPrice)}
          <span style={{ position: "absolute", left: -4, top: "52%", height: 4, width: `${(barre * 104).toFixed(1)}%`, background: INK }} />
        </span>
      </div>
      <Tampon f={f} debut={prix + 5} pct={deal.discountPercent} taille={180} style={{ left: 740, top: 430 }} />
    </Scene>
  );
};

// ── Montage : plein d'autres promos ──────────────────────────────
const Montage: React.FC<{ items: SoldesVoixProps["montage"]; nbOffres: number; nbBoutiques: number; longueur: number }> = ({ items, nbOffres, nbBoutiques, longueur }) => {
  const f = useCurrentFrame();
  const compte = nbOffres * p(f, 2, 26);
  // Défilement continu jusqu'au bout (et pendant que la fin pousse la scène) : pas d'image figée.
  const pas = Math.max(4, Math.floor((longueur - 8) / Math.max(1, items.length)));
  const i = items.length ? Math.max(0, Math.floor((f - 8) / pas)) % items.length : 0;
  const local = f - 8 - i * pas;
  const k = p(local, 0, 4);
  const item = items[i];
  return (
    <Scene>
      <div style={{ position: "absolute", top: 250, left: 96, right: 120 }}>
        <Monte f={f} debut={0}><Surtitre texte="Et ce n'est pas tout" /></Monte>
        <div style={{ marginTop: 20, fontFamily: SERIF, fontWeight: 600, fontSize: 180, lineHeight: 1, letterSpacing: -5, color: INK }}>{nombre(compte)}</div>
        <Monte f={f} debut={6}>
          <div style={{ fontFamily: SERIF, fontWeight: 500, fontStyle: "italic", fontSize: 80, lineHeight: 1.1, color: INK }}>promos</div>
        </Monte>
        <Monte f={f} debut={12} style={{ marginTop: 18 }}>
          <div style={{ fontFamily: SANS, fontWeight: 400, fontSize: 42, lineHeight: 1.35, color: INK, opacity: 0.8 }}>
            dans {nbBoutiques} boutiques partenaires, vérifiées chaque nuit.
          </div>
        </Monte>
      </div>
      {item && f >= 8 ? (
        <div style={{ position: "absolute", left: 120, right: 140, top: 830, height: 560, display: "flex", alignItems: "center", justifyContent: "center" }}>
          <Img src={fichier(item.src)} style={{ maxWidth: "100%", maxHeight: "100%", objectFit: "contain", opacity: k,
            transform: `scale(${(1.08 - 0.08 * k).toFixed(3)})` }} />
        </div>
      ) : null}
      {item && f >= 8 ? (
        <div style={{ position: "absolute", top: 1420, left: 96, right: 120, textAlign: "center" }}>
          <Surtitre texte={item.brand} style={{ color: INK, letterSpacing: 8 }} />
        </div>
      ) : null}
    </Scene>
  );
};

// ── Fin ──────────────────────────────────────────────────────────
const Fin: React.FC<{ mode: SoldesVoixProps["mode"] }> = ({ mode }) => {
  const f = useCurrentFrame();
  const pouls = 1 + 0.025 * Math.sin(Math.max(0, f - 30) / 6);
  return (
    <Scene>
      <AbsoluteFill style={{ alignItems: "center", textAlign: "center", padding: "0 80px" }}>
        <Monte f={f} debut={0} style={{ marginTop: 330 }}>
          {/* Logo du site : seul le mot GOLDEALS CLUB (zone 129-670 × 222-276 de logo.png), agrandi. */}
          <div style={{ width: 649, height: 65, overflow: "hidden", position: "relative" }}>
            <Img src={staticFile("logo.png")} style={{ position: "absolute", width: 960, height: 614, left: -155, top: -266, mixBlendMode: "multiply" }} />
          </div>
        </Monte>
        <Monte f={f} debut={0} style={{ marginTop: 100 }}>
          <div style={{ fontFamily: SERIF, fontWeight: 500, fontSize: 132, lineHeight: 1.04, letterSpacing: -3, color: INK }}>On déniche.</div>
        </Monte>
        <Monte f={f} debut={14}>
          <div style={{ fontFamily: SERIF, fontWeight: 500, fontStyle: "italic", fontSize: 132, lineHeight: 1.1, letterSpacing: -3, color: INK }}>Vous cliquez.</div>
        </Monte>
        <Monte f={f} debut={22} style={{ marginTop: 70 }}>
          <div style={{ fontFamily: SANS, fontWeight: 600, fontSize: 56, color: INK, borderBottom: `3px solid ${INK}`, paddingBottom: 10 }}>goldealsclub.com</div>
        </Monte>
        {mode === "avant" ? (
          <Monte f={f} debut={30} style={{ marginTop: 34 }}>
            <div style={{ fontFamily: SANS, fontWeight: 400, fontSize: 38, color: INK, opacity: 0.7 }}>Soldes d'hiver : mercredi 6 janvier, dès 8 h</div>
          </Monte>
        ) : null}
        <Monte f={f} debut={28} style={{ marginTop: 60 }}>
          <div style={{ display: "inline-flex", alignItems: "center", gap: 18, background: INK, color: PAPER, borderRadius: 999, padding: "24px 48px",
            fontFamily: SANS, fontWeight: 600, fontSize: 42, transform: `scale(${pouls.toFixed(4)})` }}>
            Lien en bio
            <svg width="40" height="40" viewBox="0 0 24 24"><path d="M5 12h13M13 6l6 6-6 6" fill="none" stroke={PAPER} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </div>
        </Monte>
      </AbsoluteFill>
    </Scene>
  );
};

export const SoldesVoix: React.FC<SoldesVoixProps> = ({ mode, deals, hero, montage, nbBoutiques, nbOffres, scenes, fondTransparent }) => {
  let debut = 0;
  const total = soldesVoixFrames(scenes);
  return (
    <AbsoluteFill style={{ background: fondTransparent ? "transparent" : PAPER }}>
      {scenes.map((s, n) => {
        const from = debut;
        debut += s.frames;
        // Chaque scène reste visible pendant que la suivante la pousse.
        const duree = Math.min(total - from, s.frames + (n < scenes.length - 1 ? POUSSEE : 0));
        let contenu: React.ReactNode = null;
        if (s.id === "accroche") contenu = <Accroche mode={mode} deal={deals[hero] || deals[0]} longueur={s.frames} />;
        else if (/^o\d+$/.test(s.id)) {
          const i = Number(s.id.slice(1)) - 1;
          if (deals[i]) contenu = <Offre deal={deals[i]} index={i} total={deals.length} longueur={s.frames} prix={s.prix ?? Math.round(s.frames * 0.45)} />;
        } else if (s.id === "montage") contenu = <Montage items={montage} nbOffres={nbOffres} nbBoutiques={nbBoutiques} longueur={s.frames} />;
        else if (s.id === "fin") contenu = <Fin mode={mode} />;
        return <Sequence key={s.id} from={from} durationInFrames={duree}>{contenu}</Sequence>;
      })}
    </AbsoluteFill>
  );
};
