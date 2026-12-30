/**
 * Épisode 1 « Les soldes arrivent », version présentation de Goldeals Club (brief du 29/12) :
 * galerie des enseignes partenaires, signature « Vos boutiques préférées. Une seule adresse. »,
 * fonctionnement du site, alerte soldes. Même univers que les épisodes (papier, rayons, mannequin,
 * mécanique, lumières) ; les logos sont les fichiers officiels du site, jamais redessinés.
 */
import React from "react";
import { AbsoluteFill, Easing, Img, staticFile, useCurrentFrame } from "remotion";
import { Defs, Fond, Mannequin, Sacs, Colle, k, amorti, TAU, PAPIER, CARTON, ROUGE, BORDEAUX, OCRE, NOIR, ENCRE, GOTHIC, SCRIPT, JOST, ITALIQUE } from "./SoldesVintage";
import { angleRayons } from "./SoldesEpisodes";

// ── Les enseignes partenaires (catalogue du 29/12 : toutes actives) ──
export type Partenaire = { nom: string; src: string; ratio: number; echelle?: number };
export const PARTENAIRES: Partenaire[] = [
  { nom: "JD Sports", src: "partenaires/partner-jdsports.png", ratio: 1 },
  { nom: "Snipes", src: "partenaires/partner-snipes.svg", ratio: 742 / 263 },
  { nom: "Puma", src: "partenaires/partner-puma.svg", ratio: 48 / 37 },
  { nom: "Superdry", src: "partenaires/partner-superdry.svg", ratio: 1011 / 169 },
  { nom: "Blue Tomato", src: "partenaires/partner-bluetomato.svg", ratio: 190 / 53 },
  { nom: "DressInn", src: "partenaires/partner-dressinn.svg", ratio: 3.6 },
  { nom: "Direct Running", src: "partenaires/partner-directrunning.svg", ratio: 97 / 28 },
];
const pa = (nom: string, fichier: string, ratio: number): Partenaire => ({ nom, src: `partenaires/partner-${fichier}`, ratio });
/** Toutes les boutiques partenaires qui ont un logo officiel sur le site, dans l'ordre du mur (les plus connues en haut,
 *  les boutiques d'un même groupe dispersées). Filtrées le jour du rendu sur les boutiques présentes au catalogue. */
export const MUR: Partenaire[] = [
  PARTENAIRES[0], PARTENAIRES[1], PARTENAIRES[2], PARTENAIRES[3],
  pa("Atmosfera Sport", "atmosferasport.png", 608 / 120), PARTENAIRES[5], pa("Sport Is Good", "sportisgood.svg", 2.97), PARTENAIRES[4],
  PARTENAIRES[6], pa("RunnerInn", "runnerinn.svg", 7), pa("PlanetFoot", "planetfoot.png", 800 / 104), pa("Foot Store", "foot-store.svg", 1.212),
  pa("Basket Center", "basketcenter.svg", 1.212), pa("TrekkInn", "trekkinn.svg", 4.333), pa("Sneakids", "sneakids.svg", 1.499), pa("Wilson", "wilson.svg", 4.035),
  pa("Sneakin", "sneakin.svg", 1.976), pa("GoalInn", "goalinn.svg", 2.839), pa("Deeluxe", "deeluxe.svg", 4.594), pa("Kaporal", "kaporal.png", 151 / 60),
  pa("TrainInn", "traininn.svg", 4.048), pa("Training Fit", "trainingfit.svg", 1.212), pa("SnowInn", "snowinn.svg", 5.742), pa("Geographical Norway", "geographicalnorway.png", 258 / 44),
  pa("KidInn", "kidinn.svg", 2.889), pa("Sport Outlet", "sportoutlet.svg", 4.535), pa("XtremeInn", "xtremeinn.svg", 5.974),
];
/** Le mur, limité aux boutiques présentes au catalogue (noms du flux, sans « FR »/« EU ») ; sans liste, tout le mur. */
export const EXCLUES_PUB = ["Blue Tomato"]; // programme d'affiliation : pas de publicité Meta
export const murDuJour = (boutiques?: string[], exclues: string[] = []) => {
  if (!boutiques || !boutiques.length) return MUR.filter((p) => !exclues.includes(p.nom));
  const presentes = new Set(boutiques.map((b) => b.replace(/\s+(FR|EU|France)$/i, "").trim().toLowerCase()));
  return MUR.filter((p) => presentes.has(p.nom.toLowerCase()) && !exclues.includes(p.nom));
};
/** Nombre de cases du mur : les logos, plus une case « + N autres » si des boutiques partenaires n'ont pas de logo officiel. */
const casesMur = (mur: Partenaire[], nb: number) => mur.length + (nb > mur.length ? 1 : 0);
/** La case « + N autres boutiques » : même plaque que les logos, chiffre et mot en lettres de l'enseigne. */
export const PlaqueAutres: React.FC<{ n: number; x: number; y: number; w: number; h: number }> = ({ n, x, y, w, h }) => (
  <g>
    <rect x={x + 9} y={y + 11} width={w} height={h} rx={16} fill={ENCRE} opacity={0.28} />
    <rect x={x} y={y} width={w} height={h} rx={16} fill={NOIR} stroke={OCRE} strokeWidth={5} />
    <text x={x + w / 2} y={y + h / 2 + 2} textAnchor="middle" fontFamily={GOTHIC} fontSize={58} fill="#F1C66B">+{n}</text>
    <text x={x + w / 2} y={y + h / 2 + 36} textAnchor="middle" fontFamily={GOTHIC} fontSize={24} letterSpacing="2" fill="#FBF6EA">AUTRES BOUTIQUES</text>
  </g>
);
/** Case n° i du mur : 4 colonnes, la dernière rangée centrée. */
const MUR_W = 206, MUR_H = 112, MUR_GX = 12, MUR_GY = 12, MUR_Y = 360, MUR_X0 = 60, MUR_L = 860;
const caseMur = (i: number, n: number) => {
  const col = i % 4, ligne = Math.floor(i / 4), derniere = Math.floor((n - 1) / 4), dansLigne = ligne === derniere ? n - derniere * 4 : 4;
  const x0 = MUR_X0 + (MUR_L - (dansLigne * MUR_W + (dansLigne - 1) * MUR_GX)) / 2;
  return { x: x0 + col * (MUR_W + MUR_GX), y: MUR_Y + ligne * (MUR_H + MUR_GY), w: MUR_W, h: MUR_H };
};
export const MOT = { src: "campagne/logo-mot.png", ratio: 550 / 65 };

/** Le logo, dans la plus grande boîte qui le contient sans le déformer. */
export const LogoPartenaire: React.FC<{ p: Partenaire; cx: number; cy: number; w: number; h: number }> = ({ p, cx, cy, w, h }) => {
  const W = Math.min(w, h * p.ratio) * (p.echelle ?? 1), H = W / p.ratio;
  return <image href={staticFile(p.src)} x={cx - W / 2} y={cy - H / 2} width={W} height={H} preserveAspectRatio="xMidYMid meet" />;
};

/** Ampoules sur le pourtour d'un cadre ; `allume` 0 → 1 : elles s'allument l'une après l'autre. */
export const Ampoules: React.FC<{ x: number; y: number; w: number; h: number; pas: number; allume: number; r?: number }> = ({ x, y, w, h, pas, allume, r = 6 }) => {
  const pts: Array<[number, number]> = [];
  for (let a = 0; a <= w; a += pas) { pts.push([x + a, y]); }
  for (let a = pas; a <= h; a += pas) pts.push([x + w, y + a]);
  for (let a = w - pas; a >= 0; a -= pas) pts.push([x + a, y + h]);
  for (let a = h - pas; a > 0; a -= pas) pts.push([x, y + a]);
  return (
    <g>
      {pts.map(([px, py], i) => {
        const on = allume * pts.length > i;
        return (
          <g key={i}>
            {on ? <circle cx={px} cy={py} r={r * 2.4} fill="#F6DFA0" opacity={0.35} /> : null}
            <circle cx={px} cy={py} r={r} fill={on ? "#FBEFC4" : "#7a6a50"} stroke={ENCRE} strokeWidth={1.6} />
          </g>
        );
      })}
    </g>
  );
};

/** Plaque émaillée : fond crème, liseré, ombre imprimée, vis ou ampoules ; le logo officiel au centre. */
const Plaque: React.FC<{ p: Partenaire; x: number; y: number; w: number; h: number; allume?: number; ampoules?: boolean; fond?: string; bord?: string; serre?: boolean }> = ({ p, x, y, w, h, allume = 1, ampoules = true, fond = "#FBF6EA", bord = NOIR, serre = false }) => (
  <g>
    <rect x={x + 9} y={y + 11} width={w} height={h} rx={16} fill={ENCRE} opacity={0.28} />
    <rect x={x} y={y} width={w} height={h} rx={16} fill={fond} stroke={bord} strokeWidth={5} />
    <rect x={x + 12} y={y + 12} width={w - 24} height={h - 24} rx={10} fill="none" stroke={OCRE} strokeWidth={2.5} />
    <LogoPartenaire p={p} cx={x + w / 2} cy={y + h / 2} w={serre ? w - 34 : w - 70} h={serre ? h - 30 : h - 64} />
    {ampoules ? <Ampoules x={x + 6} y={y + 6} w={w - 12} h={h - 12} pas={Math.max(34, Math.round((w - 12) / 9))} allume={allume} r={5} /> : serre ? null : (
      [[x + 22, y + 22], [x + w - 22, y + 22], [x + 22, y + h - 22], [x + w - 22, y + h - 22]].map(([a, b], i) => <circle key={i} cx={a} cy={b} r={5} fill={OCRE} stroke={ENCRE} strokeWidth={1.2} />)
    )}
  </g>
);

/** Projecteur : un cône de lumière chaude, posé par-dessus en « écran ». */
const Projecteur: React.FC<{ x: number; y: number; cible: [number, number]; largeur: number; force: number }> = ({ x, y, cible, largeur, force }) => {
  if (force <= 0.01) return null;
  const [cx, cy] = cible;
  return (
    <g style={{ mixBlendMode: "screen" }} opacity={force}>
      <path d={`M${x - 14} ${y} L${x + 14} ${y} L${cx + largeur / 2} ${cy} L${cx - largeur / 2} ${cy} Z`} fill="#F6DFA0" opacity={0.22} />
      <ellipse cx={cx} cy={cy} rx={largeur / 2} ry={largeur / 7} fill="#F6DFA0" opacity={0.28} />
    </g>
  );
};

/** Compteur mécanique à rouleaux (chiffres qui défilent jusqu'à la valeur). */
export const Rouleaux: React.FC<{ valeur: number; x: number; y: number; debut: number; taille?: number }> = ({ valeur, x, y, debut, taille = 96 }) => {
  const f = useCurrentFrame();
  const chiffres = String(valeur).split("").map(Number);
  const H = taille * 1.1, W = taille * 0.62;
  return (
    <g transform={`translate(${x} ${y})`}>
      {chiffres.map((c, i) => {
        const tours = (i === chiffres.length - 1 ? 2 : 1) * 10 + c;
        const pos = tours * k(f, debut + i * 4, 22 + i * 6, Easing.bezier(0.3, 0.1, 0.2, 1));
        return (
          <g key={i} transform={`translate(${i * (W + 8)} 0)`}>
            <rect x={0} y={0} width={W} height={H} rx={8} fill={NOIR} stroke={OCRE} strokeWidth={3} />
            <clipPath id={`rl-${x}-${i}`}><rect x={0} y={0} width={W} height={H} rx={8} /></clipPath>
            <g clipPath={`url(#rl-${x}-${i})`}>
              {[-1, 0, 1].map((d) => {
                const n = Math.floor(pos) + d, dy = (n - pos) * H;
                return <text key={d} x={W / 2} y={H * 0.8 + dy} textAnchor="middle" fontFamily={GOTHIC} fontSize={taille} fill={PAPIER}>{((n % 10) + 10) % 10}</text>;
              })}
            </g>
            <line x1={4} x2={W - 4} y1={H / 2} y2={H / 2} stroke={PAPIER} strokeOpacity={0.25} strokeWidth={2} />
          </g>
        );
      })}
    </g>
  );
};

/** Le décor commun : papier, rayons, défs. `kicks` : instants où les rayons accélèrent (une enseigne apparaît). */
/** Angle des rayons au début de la scène : dans l'épisode, une scène qui suit sans coupure reprend les rayons là où la précédente les a laissés. */
export const AngleDepart = React.createContext(0);
/** Angle des rayons d'une scène à l'image f (pour enchaîner la suivante sans saut). */
export const angleDecor = (f: number, kicks: number[] = [], vitesse = 1, depart = 0) => depart + angleRayons(f, vitesse) + kicks.reduce((s, t) => s + 7 * k(f, t, 14), 0);
export const KICKS_GALERIE = (t: TempsGalerie) => [t.jd, t.snipes, t.puma, t.autres + 10, t.autres + 22, t.compteur];
const Decor: React.FC<{ kicks?: number[]; vitesse?: number; children: React.ReactNode }> = ({ kicks = [], vitesse = 1, children }) => {
  const f = useCurrentFrame();
  const angle = angleDecor(f, kicks, vitesse, React.useContext(AngleDepart));
  return (
    <AbsoluteFill>
      <Fond angle={angle} />
      <svg width="1080" height="1920" style={{ position: "absolute", left: 0, top: 0, overflow: "visible" }}>
        <Defs />
        {children}
      </svg>
    </AbsoluteFill>
  );
};

/** Balancement d'une enseigne autour de son point d'accroche, après son arrivée. */
const balance = (f: number, t: number, amp = 3.2) => (f > t ? amorti((f - t) / 30, amp, 1.15, 0.55) : 0);

// ════════════════════════════════════════════════════════════════════════════════════════
// 1. La galerie des enseignes — proposition A « enseignes suspendues »
//    JD Sports sous un projecteur, Snipes descend au bout de ses chaînes, Puma pivote sur son axe,
//    puis les autres s'allument dans leurs cadres ; le compteur à rouleaux donne le nombre réel.
// ════════════════════════════════════════════════════════════════════════════════════════
export type TempsGalerie = { jd: number; snipes: number; puma: number; autres: number; compteur: number };
export const GalerieEnseignes: React.FC<{ t: TempsGalerie; nbBoutiques: number; boutiques?: string[]; exclues?: string[] }> = ({ t, nbBoutiques, boutiques, exclues = [] }) => {
  const f = useCurrentFrame();
  const [jd, sn, pu] = PARTENAIRES;
  const mur = murDuJour(boutiques, exclues);
  const m = k(f, t.autres, 16, Easing.inOut(Easing.cubic)); // JD, Snipes et Puma rejoignent le mur
  const versCase = (p: Partenaire, depart: { x: number; y: number; w: number; h: number }) => {
    const c = caseMur(Math.max(0, mur.indexOf(p)), casesMur(mur, nbBoutiques));
    return { x: depart.x + (c.x - depart.x) * m, y: depart.y + (c.y - depart.y) * m, w: depart.w + (c.w - depart.w) * m, h: depart.h + (c.h - depart.h) * m };
  };
  const rj = versCase(jd, { x: 110, y: 390, w: 400, h: 250 }), rs = versCase(sn, { x: 560, y: 390, w: 410, h: 250 }), rp = versCase(pu, { x: 360, y: 700, w: 360, h: 220 });
  const projJD = k(f, t.jd - 4, 8);
  const descente = k(f, t.snipes - 10, 14, Easing.out(Easing.back(1.4)));
  const pivot = k(f, t.puma - 8, 12, Easing.out(Easing.back(1.8)));
  const tete = -6 + 5 * k(f, t.snipes - 4, 10) + 5 * k(f, t.puma - 4, 10) - 12 * k(f, t.autres + 6, 30) + 6 * k(f, t.compteur, 12); // finit à -2, comme le début de la signature
  return (
    <Decor kicks={KICKS_GALERIE(t)}>
      {/* JD Sports : le projecteur s'allume dessus */}
      <g opacity={0.25 + 0.75 * projJD} transform={`rotate(${(balance(f, t.jd, 1.5) * (1 - m)).toFixed(2)} 310 380)`}>
        <g opacity={1 - m}><line x1={200} y1={330} x2={200} y2={392} stroke={ENCRE} strokeWidth={3} /><line x1={420} y1={330} x2={420} y2={392} stroke={ENCRE} strokeWidth={3} /></g>
        <Plaque p={jd} x={rj.x} y={rj.y} w={rj.w} h={rj.h} allume={k(f, t.jd, 14)} ampoules={m < 0.05} />
      </g>
      <Projecteur x={310} y={250} cible={[310, 640]} largeur={460} force={projJD * (1 - m)} />
      {/* Snipes : descend au bout de ses deux chaînes */}
      <g opacity={descente > 0 ? 1 : 0} transform={`translate(0 ${(-760 * (1 - descente)).toFixed(1)}) rotate(${(balance(f, t.snipes, 3) * (1 - m)).toFixed(2)} 765 330)`}>
        <g opacity={1 - m}>{[655, 875].map((cx) => <line key={cx} x1={cx} y1={-200} x2={cx} y2={392} stroke={ENCRE} strokeWidth={4} strokeDasharray="9 5" />)}</g>
        <Plaque p={sn} x={rs.x} y={rs.y} w={rs.w} h={rs.h} allume={k(f, t.snipes + 2, 14)} ampoules={m < 0.05} />
      </g>
      {/* Puma : pivote mécaniquement sur son axe vertical */}
      <g transform={`translate(540 0) scale(${Math.max(0.02, Math.abs(Math.cos((1 - Math.min(1, pivot)) * Math.PI / 2)) * (pivot > 1 ? 1 : 1)).toFixed(3)} 1) translate(-540 0)`} opacity={pivot > 0.02 ? 1 : 0}>
        <line x1={540} y1={680} x2={540} y2={700} stroke={ENCRE} strokeWidth={6} opacity={1 - m} />
        <Plaque p={pu} x={rp.x} y={rp.y} w={rp.w} h={rp.h} allume={k(f, t.puma + 2, 12)} ampoules={m < 0.05} />
      </g>
      {/* « … et bien d'autres ! » : toutes les autres boutiques partenaires tombent en cascade dans le mur */}
      {mur.map((p, i) => {
        if (p === jd || p === sn || p === pu) return null;
        const r = mur.slice(0, i).filter((q) => q !== jd && q !== sn && q !== pu).length; // rang dans la cascade
        const d = t.autres + 6 + r * 0.8, a = k(f, d, 9, Easing.out(Easing.back(1.5)));
        if (a <= 0) return null;
        const c = caseMur(i, casesMur(mur, nbBoutiques)), cx = c.x + c.w / 2, cy = c.y + c.h / 2;
        return (
          <g key={p.nom} opacity={Math.min(1, a * 2.5)} transform={`translate(${cx} ${(cy - 70 * (1 - a)).toFixed(1)}) rotate(${balance(f, d + 8, 2.2).toFixed(2)}) scale(${(0.8 + 0.2 * a).toFixed(3)}) translate(${-cx} ${-cy})`}>
            <Plaque p={p} x={c.x} y={c.y} w={c.w} h={c.h} ampoules={false} serre />
          </g>
        );
      })}
      {nbBoutiques > mur.length ? (() => {
        const d = t.autres + 6 + (mur.length - 3) * 0.8 + 2, a = k(f, d, 9, Easing.out(Easing.back(1.5)));
        const c = caseMur(mur.length, mur.length + 1), cx = c.x + c.w / 2, cy = c.y + c.h / 2;
        return a > 0 ? <g opacity={Math.min(1, a * 2.5)} transform={`translate(${cx} ${(cy - 70 * (1 - a)).toFixed(1)}) scale(${(0.8 + 0.2 * a).toFixed(3)}) translate(${-cx} ${-cy})`}><PlaqueAutres n={nbBoutiques - mur.length} {...c} /></g> : null;
      })() : null}
      {/* le nombre réel de boutiques partenaires */}
      <g opacity={k(f, t.compteur - 2, 8)}>
        <Rouleaux valeur={nbBoutiques} x={250} y={1262} debut={t.compteur} taille={112} />
        <text x={430} y={1352} fontFamily={GOTHIC} fontSize={86} fill={NOIR} letterSpacing="2">BOUTIQUES</text>
        <text x={432} y={1398} fontFamily={GOTHIC} fontSize={44} fill={ROUGE} letterSpacing="6">PARTENAIRES</text>
      </g>
      {/* le titre au premier plan : l'enseigne Snipes passe derrière pendant sa descente */}
      <text x={540} y={300} textAnchor="middle" fontFamily={GOTHIC} fontSize={56} letterSpacing="4" fill={NOIR} opacity={k(f, 2, 10)}>NOS BOUTIQUES PARTENAIRES</text>
      <line x1={250} x2={830} y1={322} y2={322} stroke={ROUGE} strokeWidth={4} opacity={k(f, 6, 10)} />
      <Mannequin x={-60} y={1300} s={0.5} entree={-60} sacs={false} tete={tete} reactions={[t.jd + 2, t.snipes + 2, t.puma + 2]} />
    </Decor>
  );
};

// ── Proposition B « le tableau du grand magasin » : un panneau d'annonces laqué où les plaques glissent l'une après l'autre ──
export const TableauMagasin: React.FC<{ t: TempsGalerie; nbBoutiques: number }> = ({ t, nbBoutiques }) => {
  const f = useCurrentFrame();
  const instants = [t.jd, t.snipes, t.puma, ...PARTENAIRES.slice(3).map((_, i) => t.autres + i * 5)];
  const X = 120, Y = 300, W = 840, LH = 128;
  const tete = -6 + instants.slice(0, 3).reduce((s, ti, i) => s + (i % 2 ? -3 : 3) * k(f, ti - 3, 8), 0) - 6 * k(f, t.compteur, 10);
  return (
    <Decor kicks={instants.slice(0, 3)}>
      {/* le panneau laqué, liseré doré, fronton « LES BOUTIQUES » */}
      <rect x={X + 12} y={Y + 14} width={W} height={LH * 7 + 210} rx={22} fill={ENCRE} opacity={0.3} />
      <rect x={X} y={Y} width={W} height={LH * 7 + 210} rx={22} fill="#2a1d16" stroke={OCRE} strokeWidth={6} />
      <rect x={X + 16} y={Y + 16} width={W - 32} height={LH * 7 + 178} rx={14} fill="none" stroke={OCRE} strokeOpacity={0.6} strokeWidth={2} />
      <text x={540} y={Y + 92} textAnchor="middle" fontFamily={GOTHIC} fontSize={70} letterSpacing="8" fill="#E6C57A">LES BOUTIQUES</text>
      <image href={staticFile(MOT.src)} x={540 - 170} y={Y + 108} width={340} height={340 / MOT.ratio} style={{ filter: "invert(1) sepia(0.6) saturate(2) brightness(0.95)" }} />
      {PARTENAIRES.map((p, i) => {
        const a = k(f, instants[i] - 6, 9, Easing.out(Easing.back(1.3)));
        const y = Y + 170 + i * LH;
        const lit = k(f, instants[i], 8);
        return (
          <g key={p.nom}>
            <rect x={X + 40} y={y} width={W - 80} height={LH - 18} rx={8} fill="#1b130e" />
            <g transform={`translate(${((1 - a) * 900).toFixed(1)} 0)`}>
              <rect x={X + 40} y={y} width={W - 80} height={LH - 18} rx={8} fill="#FBF6EA" stroke={OCRE} strokeWidth={3} />
              <LogoPartenaire p={p} cx={X + 300} cy={y + (LH - 18) / 2} w={380} h={74} />
              <circle cx={X + W - 90} cy={y + (LH - 18) / 2} r={14} fill={lit > 0.5 ? "#FBEFC4" : "#7a6a50"} stroke={ENCRE} strokeWidth={2} />
              {lit > 0.5 ? <circle cx={X + W - 90} cy={y + (LH - 18) / 2} r={32} fill="#F6DFA0" opacity={0.3} /> : null}
            </g>
          </g>
        );
      })}
      <g opacity={k(f, t.compteur - 2, 8)}>
        <Rouleaux valeur={nbBoutiques} x={150} y={1440} debut={t.compteur} taille={80} />
        <text x={286} y={1498} fontFamily={GOTHIC} fontSize={56} fill={NOIR} letterSpacing="2">BOUTIQUES PARTENAIRES</text>
      </g>
      <Mannequin x={775} y={1425} s={0.52} entree={-60} sacs={false} tete={tete} reactions={instants.slice(0, 3).map((x) => x + 2)} />
    </Decor>
  );
};

// ════════════════════════════════════════════════════════════════════════════════════════
// 2. La signature « Vos boutiques préférées. Une seule adresse. »
// ════════════════════════════════════════════════════════════════════════════════════════
export type TempsSignature = { rassemble: number; preferees: number; adresse: number; site: number; compteur?: number };

/** Le médaillon Goldeals Club : disque crème, couronne d'ampoules, mot-symbole officiel. */
const Medaillon: React.FC<{ cx: number; cy: number; r: number; allume: number }> = ({ cx, cy, r, allume }) => {
  const n = 28;
  return (
    <g>
      <circle cx={cx + 10} cy={cy + 12} r={r} fill={ENCRE} opacity={0.3} />
      <circle cx={cx} cy={cy} r={r} fill={NOIR} stroke={OCRE} strokeWidth={8} />
      <circle cx={cx} cy={cy} r={r - 34} fill="#FBF6EA" stroke={OCRE} strokeWidth={4} />
      {Array.from({ length: n }, (_, i) => {
        const a = (i / n) * TAU - Math.PI / 2, on = allume * n > i;
        const x = cx + Math.cos(a) * (r - 17), y = cy + Math.sin(a) * (r - 17);
        return (
          <g key={i}>
            {on ? <circle cx={x} cy={y} r={14} fill="#F6DFA0" opacity={0.4} /> : null}
            <circle cx={x} cy={y} r={6.5} fill={on ? "#FBEFC4" : "#7a6a50"} />
          </g>
        );
      })}
      <image href={staticFile(MOT.src)} x={cx - (r - 44)} y={cy - (r - 44) / MOT.ratio} width={2 * (r - 44)} height={(2 * (r - 44)) / MOT.ratio} />
      <text x={cx} y={cy - 58} textAnchor="middle" fontFamily={GOTHIC} fontSize={24} letterSpacing="3" fill={ROUGE}>LES MEILLEURES AFFAIRES</text>
      <text x={cx} y={cy + 80} textAnchor="middle" fontFamily={GOTHIC} fontSize={24} letterSpacing="3" fill={ROUGE}>SNEAKERS · STREETWEAR</text>
    </g>
  );
};

/** Écriture manuscrite qui se trace de gauche à droite. */
export const Manuscrit: React.FC<{ texte: string; x: number; y: number; taille: number; debut: number; duree: number; couleur?: string }> = ({ texte, x, y, taille, debut, duree, couleur = NOIR }) => {
  const f = useCurrentFrame();
  const a = k(f, debut, duree, Easing.inOut(Easing.cubic));
  return (
    <div style={{ position: "absolute", left: 0, right: 0, top: y, textAlign: "center", fontFamily: SCRIPT, fontSize: taille, lineHeight: 1.1, color: couleur,
      textShadow: `4px 4px 0 rgba(38,32,27,.18)`, clipPath: `inset(-30% ${((1 - a) * 100).toFixed(1)}% -30% 0)`, transform: `translateX(${x}px)` }}>{texte}</div>
  );
};

/** Tampon encreur : le texte s'imprime d'un coup (choc, encre un peu irrégulière). */
const Tampon: React.FC<{ texte: string; y: number; t: number; taille?: number; rot?: number }> = ({ texte, y, t, taille = 118, rot = -4 }) => {
  const f = useCurrentFrame();
  if (f < t - 3) return null;
  const choc = k(f, t - 3, 4, Easing.in(Easing.quad));
  const s = 1.35 - 0.35 * choc + (f > t ? amorti((f - t) / 30, 0.04, 0.25, 0.12) : 0);
  return (
    <div style={{ position: "absolute", left: 0, right: 0, top: y, display: "flex", justifyContent: "center", opacity: choc }}>
      <div style={{ transform: `rotate(${rot}deg) scale(${s.toFixed(4)})`, border: `7px solid ${ROUGE}`, borderRadius: 14, padding: "6px 34px 2px", fontFamily: GOTHIC, fontSize: taille,
        lineHeight: 1, letterSpacing: "0.04em", color: ROUGE, textTransform: "uppercase", filter: "url(#encre)", background: "rgba(251,246,234,.55)" }}>{texte}</div>
    </div>
  );
};

/** Ruban rouge qui se déroule, avec le site. */
const RubanSite: React.FC<{ y: number; t: number; texte?: string }> = ({ y, t, texte = "GOLDEALSCLUB.COM" }) => {
  const f = useCurrentFrame();
  const a = k(f, t, 14, Easing.out(Easing.cubic));
  if (a <= 0) return null;
  return (
    <div style={{ position: "absolute", left: 0, right: 0, top: y, display: "flex", justifyContent: "center" }}>
      <div style={{ background: ROUGE, color: PAPIER, fontFamily: GOTHIC, fontSize: 76, letterSpacing: "0.08em", padding: "10px 46px 6px", boxShadow: `8px 9px 0 ${BORDEAUX}`,
        clipPath: `inset(0 ${(((1 - a) * 100) / 2).toFixed(1)}% 0 ${(((1 - a) * 100) / 2).toFixed(1)}%)`, whiteSpace: "nowrap" }}>{texte}</div>
    </div>
  );
};

/** Proposition A « la couronne » : les enseignes se rassemblent autour du médaillon Goldeals Club. */
export const SignatureCouronne: React.FC<{ t: TempsSignature; boutiques?: string[]; nbBoutiques?: number; exclues?: string[] }> = ({ t, boutiques, nbBoutiques = 0, exclues = [] }) => {
  const f = useCurrentFrame();
  const cx = 540, cy = 860;
  const avance = 1 + 0.05 * k(f, t.rassemble, 90, Easing.inOut(Easing.sin)); // légère avancée de caméra
  const places = PARTENAIRES.map((_, i) => {
    const a = (i / PARTENAIRES.length) * TAU - Math.PI / 2 + 0.22;
    return [cx + Math.cos(a) * 375, cy + Math.sin(a) * 330] as [number, number];
  });
  const mur = murDuJour(boutiques, exclues);
  const remplace = mur.find((p) => !PARTENAIRES.includes(p)) ?? PARTENAIRES[0];
  const COURONNE = PARTENAIRES.map((p) => (exclues.includes(p.nom) ? remplace : p)); // une enseigne exclue de la pub cède sa place
  const nCases = casesMur(mur, nbBoutiques);
  const depart = COURONNE.map((p) => { const c = caseMur(Math.max(0, mur.indexOf(p)), nCases); return [c.x + c.w / 2, c.y + c.h / 2] as [number, number]; }); // leur case dans le mur
  const efface = k(f, t.rassemble, 12);
  return (
    <>
      <AbsoluteFill style={{ transform: `scale(${avance.toFixed(4)})`, transformOrigin: "540px 860px" }}>
        <Decor kicks={[t.rassemble, t.adresse]} vitesse={1.6}>
          {/* le reste du mur s'efface pour laisser place au médaillon */}
          {efface < 1 ? mur.map((p, i) => {
            if (COURONNE.includes(p)) return null;
            const c = caseMur(i, nCases);
            return <g key={p.nom} opacity={1 - efface} transform={`translate(0 ${(40 * efface).toFixed(1)})`}><Plaque p={p} x={c.x} y={c.y} w={c.w} h={c.h} ampoules={false} serre /></g>;
          }) : null}
          {efface < 1 && nCases > mur.length ? <g opacity={1 - efface} transform={`translate(0 ${(40 * efface).toFixed(1)})`}><PlaqueAutres n={nbBoutiques - mur.length} {...caseMur(mur.length, nCases)} /></g> : null}
          {/* le compteur (déjà stabilisé) reste affiché pendant le rassemblement, puis s'efface avant le tampon */}
          {t.compteur !== undefined && nbBoutiques > 0 && f < t.compteur + 8 ? (
            <g opacity={1 - k(f, t.compteur, 8)}>
              <Rouleaux valeur={nbBoutiques} x={430} y={1352} debut={-200} taille={92} />
              <text x={582} y={1412} fontFamily={GOTHIC} fontSize={64} fill={NOIR} letterSpacing="2">BOUTIQUES</text>
              <text x={582} y={1456} fontFamily={GOTHIC} fontSize={40} fill={ROUGE} letterSpacing="3">PARTENAIRES</text>
            </g>
          ) : null}
          {/* les enseignes passent derrière le médaillon en rejoignant la couronne */}
          {COURONNE.map((p, i) => {
            const a = k(f, t.rassemble + 2 + i * 2, 20, Easing.inOut(Easing.cubic));
            const [x0, y0] = depart[i], [x1, y1] = places[i];
            const x = x0 + (x1 - x0) * a, y = y0 + (y1 - y0) * a, s = 0.515 + 0.065 * a;
            return (
              <g key={p.nom} transform={`translate(${x} ${y}) scale(${s.toFixed(3)}) rotate(${balance(f, t.rassemble + 24 + i * 3, 2.5).toFixed(2)})`}>
                <Plaque p={p} x={-200} y={-100} w={400} h={200} ampoules={false} />
              </g>
            );
          })}
          <g opacity={k(f, t.rassemble + 4, 10)}><Medaillon cx={cx} cy={cy} r={215} allume={k(f, t.rassemble + 18, 26, Easing.linear)} /></g>
          {/* « Une seule adresse » : petite ponctuation de lumière */}
          <circle cx={cx} cy={cy} r={300} fill="#F6DFA0" opacity={0.25 * Math.sin(Math.PI * Math.min(1, Math.max(0, (f - t.adresse) / 14)))} style={{ mixBlendMode: "screen" }} />
        </Decor>
      </AbsoluteFill>
      <Manuscrit texte="Vos boutiques préférées." x={0} y={276} taille={104} debut={t.preferees} duree={22} />
      <Tampon texte="Une seule adresse." y={1272} t={t.adresse} taille={104} />
      <RubanSite y={1430} t={t.site} />
      <svg width="1080" height="1920" style={{ position: "absolute", left: 0, top: 0, overflow: "visible" }}>
        <Mannequin x={-40} y={1270} s={0.58} entree={-60} sacs={false} tete={-2 - 6 * k(f, 4, 12) + 6 * k(f, t.adresse - 2, 8)} reactions={[t.adresse + 1]} />
      </svg>
    </>
  );
};

/** Proposition B « la plaque d'adresse » : une seule façade, toutes les enseignes dessous ; « Une seule adresse. » bascule,
 *  puis la plaque émaillée de l'adresse : GOLDEALSCLUB.COM. */
export const SignaturePlaque: React.FC<{ t: TempsSignature }> = ({ t }) => {
  const f = useCurrentFrame();
  const fronton = k(f, t.rassemble, 12, Easing.out(Easing.back(1.4)));
  const bascule = k(f, t.adresse - 4, 10, Easing.out(Easing.back(1.6)));
  const plaque = k(f, t.site - 4, 12, Easing.out(Easing.back(1.5)));
  const arcades = PARTENAIRES.map((_, i) => (i < 4 ? [150 + i * 260, 790] : [280 + (i - 4) * 260, 995]) as [number, number]);
  return (
    <>
      <Decor kicks={[t.rassemble, t.adresse]} vitesse={1.6}>
        {/* le fronton : une seule enseigne, à ampoules */}
        <g transform={`translate(0 ${(90 - 260 * (1 - fronton)).toFixed(1)})`}>
          <rect x={110} y={440} width={860} height={170} rx={20} fill={NOIR} stroke={OCRE} strokeWidth={6} />
          <rect x={136} y={466} width={808} height={118} rx={10} fill="#FBF6EA" />
          <image href={staticFile(MOT.src)} x={180} y={525 - 720 / MOT.ratio / 2} width={720} height={720 / MOT.ratio} />
          <Ampoules x={122} y={452} w={836} h={146} pas={38} allume={k(f, t.rassemble + 6, 26, Easing.linear)} r={6} />
        </g>
        {/* les enseignes partenaires, côte à côte sous le même toit */}
        {PARTENAIRES.map((p, i) => {
          const a = k(f, t.rassemble + 8 + i * 3, 12, Easing.out(Easing.back(1.5)));
          const [x, y] = arcades[i];
          return (
            <g key={p.nom} opacity={Math.min(1, a * 3)} transform={`translate(${x} ${y - 40 * (1 - a)}) rotate(${balance(f, t.rassemble + 20 + i * 3, 2.5).toFixed(2)})`}>
              <line x1={-60} y1={-58} x2={-60} y2={-30} stroke={ENCRE} strokeWidth={3} /><line x1={60} y1={-58} x2={60} y2={-30} stroke={ENCRE} strokeWidth={3} />
              <Plaque p={p} x={-115} y={-30} w={230} h={150} ampoules={false} />
            </g>
          );
        })}
        {/* la plaque émaillée de l'adresse, vissée sur la façade */}
        <g transform={`translate(540 ${1378 - 60 * (1 - plaque)}) rotate(${((1 - plaque) * -8 + balance(f, t.site + 8, 1.5)).toFixed(2)}) scale(${(0.9 + 0.1 * plaque).toFixed(3)})`} opacity={Math.min(1, plaque * 3)}>
          <rect x={-404} y={-96} width={820} height={204} rx={26} fill={ENCRE} opacity={0.3} />
          <rect x={-416} y={-108} width={820} height={204} rx={26} fill={ROUGE} stroke="#FBF6EA" strokeWidth={10} />
          <rect x={-394} y={-86} width={776} height={160} rx={16} fill="none" stroke="#FBF6EA" strokeWidth={3} />
          <text x={-6} y={34} textAnchor="middle" fontFamily={GOTHIC} fontSize={118} letterSpacing="3" fill="#FBF6EA">GOLDEALSCLUB.COM</text>
          {[[-386, -80], [370, -80], [-386, 66], [370, 66]].map(([a, b], i) => <circle key={i} cx={a} cy={b} r={7} fill="#FBF6EA" />)}
        </g>
      </Decor>
      <Manuscrit texte="Vos boutiques préférées." x={0} y={348} taille={104} debut={t.preferees} duree={22} />
      {/* « Une seule adresse. » : une enseigne qui bascule sur son axe */}
      <div style={{ position: "absolute", left: 0, right: 0, top: 1150, display: "flex", justifyContent: "center", opacity: bascule > 0.02 ? 1 : 0 }}>
        <div style={{ transform: `perspective(900px) rotateX(${((1 - bascule) * 88).toFixed(1)}deg)`, transformOrigin: "50% 0%", background: NOIR, color: "#F1C66B", fontFamily: GOTHIC,
          fontSize: 92, letterSpacing: "0.05em", padding: "6px 40px 2px", border: `5px solid ${OCRE}`, borderRadius: 10, boxShadow: `8px 9px 0 rgba(38,32,27,.3)` }}>UNE SEULE ADRESSE.</div>
      </div>
      <svg width="1080" height="1920" style={{ position: "absolute", left: 0, top: 0, overflow: "visible" }}>
        <Mannequin x={-60} y={1400} s={0.56} entree={-60} sacs={false} tete={-10 + 7 * k(f, t.site - 2, 8)} reactions={[t.site + 1]} />
      </svg>
    </>
  );
};

// ════════════════════════════════════════════════════════════════════════════════════════
// 3. Le fonctionnement : de la vitrine Goldeals Club au site du marchand (vraie capture, vraie offre)
// ════════════════════════════════════════════════════════════════════════════════════════
export type TempsParcours = { deniche: number; choisit: number; clic: number; marchand: number; badges: number };
export type OffreDemo = { capture: string; marchand: Partenaire; produit: string; prix: string };
const ETAPES = ["On déniche les meilleures affaires", "Vous choisissez votre offre", "Vous achetez directement\nchez le partenaire"];

/** Curseur rétro : une main gantée, index tendu. */
const Main: React.FC<{ x: number; y: number; appui: number }> = ({ x, y, appui }) => (
  <g transform={`translate(${x} ${y}) scale(${(1 - 0.08 * appui).toFixed(3)}) rotate(-18)`}>
    <path d="M0 0 C-6 -8 -6 -46 0 -60 C6 -66 16 -64 18 -54 L20 -18 C28 -24 40 -22 42 -12 C50 -16 60 -12 60 -2 C68 -4 76 2 76 12 L76 44 C76 70 60 88 34 88 L10 88 C-8 88 -20 76 -26 60 L-40 26 C-46 14 -36 4 -24 10 Z"
      fill="#FBF6EA" stroke={NOIR} strokeWidth={5} strokeLinejoin="round" />
    <path d="M20 -18 L20 30 M42 -12 L42 30 M60 -2 L60 32" stroke={NOIR} strokeWidth={3} />
    <path d="M-2 70 L70 70" stroke={NOIR} strokeWidth={4} />
  </g>
);

export const Parcours: React.FC<{ t: TempsParcours; offre: OffreDemo; produits: string[] }> = ({ t, offre, produits }) => {
  const f = useCurrentFrame();
  const etape = f >= t.marchand ? 2 : f >= t.choisit ? 1 : 0;
  const debutEtape = [t.deniche, t.choisit, t.marchand][etape];
  // la capture du site, dans un téléphone au cadre doré
  const P = { x: 318, y: 462, w: 444, h: 877 }; // écran (capture recadrée sur l'offre : 1170 × 2310), cadre et tampons au-dessus du bouton publicitaire
  const arrivee = k(f, t.deniche + 6, 16, Easing.out(Easing.back(1.2)));
  const retourne = k(f, t.marchand - 6, 12, Easing.inOut(Easing.cubic)); // 0 → 1 : le téléphone pivote vers la boutique du marchand
  const sx = Math.max(0.02, Math.abs(Math.cos(retourne * Math.PI)));
  const versoVisible = retourne > 0.5;
  // la main va vers le bouton « Voir l'offre » et appuie
  const bouton = { x: P.x + P.w / 2, y: P.y + P.h * 0.949 };
  const trajet = k(f, t.choisit, 18, Easing.inOut(Easing.cubic));
  const appui = Math.sin(Math.PI * Math.min(1, Math.max(0, (f - t.clic) / 8)));
  // étape 2 : la caméra s'approche du prix et du bouton (lisibles), puis recule quand le téléphone pivote
  const zoom = 1 + 0.32 * (k(f, t.choisit - 4, 14, Easing.inOut(Easing.cubic)) - k(f, t.marchand - 10, 10, Easing.inOut(Easing.cubic)));
  const ZC = { x: 540, y: P.y + P.h * 0.80 };
  const vue = (x: number, y: number) => [ZC.x + (x - ZC.x) * zoom, ZC.y + (y - ZC.y) * zoom];
  const [bx, by] = vue(bouton.x + 40, bouton.y + 40);
  const mainX = 980 + (bx - 980) * trajet, mainY = 1650 + (by - 1650) * trajet;
  const repere = Math.min(1, k(f, t.choisit + 8, 8)) * (1 - k(f, t.clic + 6, 6)); // le bouton s'entoure d'un liseré doré pendant le choix
  const recul = k(f, t.badges - 8, 12, Easing.inOut(Easing.cubic)); // le téléphone recule : place aux garanties
  return (
    <>
      <Decor kicks={[t.deniche, t.marchand]}>
        {/* les offres des enseignes convergent vers la vitrine Goldeals Club */}
        {produits.slice(0, 6).map((src, i) => {
          const a = k(f, t.deniche + i * 3, 18, Easing.inOut(Easing.cubic));
          const angle = (i / 6) * TAU + 0.4, r0 = 760, x0 = 540 + Math.cos(angle) * r0, y0 = 1060 + Math.sin(angle) * r0 * 0.9;
          const x = x0 + (540 - x0) * a, y = y0 + (954 - y0) * a, s = 1 - 0.7 * a;
          return a < 1 ? <image key={i} href={staticFile(src)} x={x - 110 * s} y={y - 90 * s} width={220 * s} height={180 * s} opacity={1 - a * 0.6} preserveAspectRatio="xMidYMid meet" /> : null;
        })}
        {/* le téléphone : recto = notre site, verso = la boutique du marchand */}
        <g transform={`translate(540 400) scale(${(1 - 0.2 * recul).toFixed(4)}) translate(-540 -400) translate(${ZC.x} ${ZC.y}) scale(${zoom.toFixed(4)}) translate(${-ZC.x} ${-ZC.y})`}>
        <g opacity={Math.min(1, arrivee * 2)} transform={`translate(540 ${954 + 80 * (1 - arrivee)}) scale(${(sx * (0.9 + 0.1 * arrivee)).toFixed(3)} ${(0.9 + 0.1 * arrivee).toFixed(3)}) translate(-540 -954)`}>
          <rect x={P.x - 26 + 12} y={P.y - 70 + 14} width={P.w + 52} height={P.h + 140} rx={58} fill={ENCRE} opacity={0.3} />
          <rect x={P.x - 26} y={P.y - 70} width={P.w + 52} height={P.h + 140} rx={58} fill={NOIR} stroke={OCRE} strokeWidth={6} />
          {!versoVisible ? (
            <g>
              <clipPath id="ecran"><rect x={P.x} y={P.y} width={P.w} height={P.h} rx={20} /></clipPath>
              <image href={staticFile(offre.capture)} x={P.x} y={P.y} width={P.w} height={P.h} preserveAspectRatio="xMidYMin slice" clipPath="url(#ecran)" />
              {/* le bouton s'enfonce */}
              <rect x={P.x + 22} y={bouton.y - 33} width={P.w - 44} height={66} fill="#FBF6EA" opacity={0.22 * appui} />
              {repere > 0 ? <rect x={P.x + 8} y={bouton.y - 40} width={P.w - 16} height={80} rx={6} fill="none" stroke="#F1C66B" strokeWidth={6} opacity={repere} /> : null}
            </g>
          ) : (
            <g>
              <rect x={P.x} y={P.y} width={P.w} height={P.h} rx={20} fill="#FBF6EA" />
              <rect x={P.x + 18} y={P.y + 18} width={P.w - 36} height={P.h - 36} rx={14} fill="none" stroke={OCRE} strokeWidth={3} />
              <text x={540} y={P.y + 100} textAnchor="middle" fontFamily={GOTHIC} fontSize={40} letterSpacing="6" fill={ROUGE}>SUR LE SITE DE</text>
              <LogoPartenaire p={offre.marchand} cx={540} cy={P.y + 250} w={360} h={200} />
              <text x={540} y={P.y + 450} textAnchor="middle" fontFamily={ITALIQUE} fontSize={38} fill={NOIR}>{offre.produit}</text>
              <text x={540} y={P.y + 530} textAnchor="middle" fontFamily={GOTHIC} fontSize={80} fill={NOIR}>{offre.prix}</text>
              {/* une coche simple : on est bien sur le site du partenaire (aucune commande n'est passée) */}
              <g transform={`translate(540 ${P.y + 660}) scale(${k(f, t.marchand + 10, 8, Easing.out(Easing.back(2))).toFixed(3)})`}>
                <circle r={62} fill="#3E7D3A" stroke="#FBF6EA" strokeWidth={6} />
                <path d="M-31 0 L-8 23 L34 -24" fill="none" stroke="#FBF6EA" strokeWidth={14} strokeLinecap="round" strokeLinejoin="round" />
              </g>
              <text x={540} y={P.y + 778} textAnchor="middle" fontFamily={GOTHIC} fontSize={38} letterSpacing="2" fill={NOIR}>ACHAT ET PAIEMENT</text>
              <text x={540} y={P.y + 822} textAnchor="middle" fontFamily={GOTHIC} fontSize={38} letterSpacing="2" fill={NOIR}>CHEZ LE PARTENAIRE</text>
            </g>
          )}
        </g>
        </g>
        {f >= t.choisit && !versoVisible ? <Main x={mainX} y={mainY} appui={appui} /> : null}
      </Decor>
      {/* l'étape en cours, en haut : numéro dans un rond + phrase */}
      <div style={{ position: "absolute", left: 50, right: 50, top: 226, padding: "12px 22px", background: "rgba(251,246,234,.94)", border: `3px solid ${NOIR}`, borderRadius: 12, boxShadow: `6px 7px 0 rgba(38,32,27,.25)`,
        display: "flex", alignItems: "center", gap: 26, opacity: k(f, debutEtape, 8),
        transform: `translateY(${((1 - k(f, debutEtape, 8)) * 16).toFixed(1)}px)` }}>
        <div style={{ flex: "none", width: 96, height: 96, borderRadius: 48, background: ROUGE, color: PAPIER, fontFamily: GOTHIC, fontSize: 70, display: "flex", alignItems: "center", justifyContent: "center", boxShadow: `5px 6px 0 ${BORDEAUX}` }}>{etape + 1}</div>
        <div style={{ fontFamily: GOTHIC, fontSize: 64, lineHeight: 1.02, color: NOIR, textTransform: "uppercase", letterSpacing: "0.02em", whiteSpace: "pre-line" }}>{ETAPES[etape]}</div>
      </div>
      {/* une vraie offre du catalogue, au prix du moment : ce n'est pas une promesse pour le 6 janvier */}
      {f < t.marchand - 4 ? (
        <div style={{ position: "absolute", right: 56, top: 358, opacity: k(f, t.deniche + 20, 8) * (1 - k(f, t.marchand - 10, 6)), transform: "rotate(2deg)",
          background: "#FBF6EA", border: `3px solid ${ROUGE}`, borderRadius: 8, padding: "4px 16px 2px", display: "flex", alignItems: "baseline", gap: 12 }}>
          <span style={{ fontFamily: GOTHIC, fontSize: 32, letterSpacing: "0.06em", color: ROUGE }}>EXEMPLE D’OFFRE</span>
          <span style={{ fontFamily: ITALIQUE, fontSize: 26, color: NOIR }}>promotion du moment</span>
        </div>
      ) : null}
      {/* les garanties (vérifiées sur le site), assez grandes pour un téléphone */}
      {["Service gratuit", "Sans surcoût", "Achat direct chez le partenaire", "Offres actualisées chaque nuit"].map((b, i) => {
        const a = k(f, t.badges + i * 4, 6, Easing.out(Easing.back(2)));
        if (a <= 0) return null;
        const pos = [[70, 1236, -3], [560, 1236, 2], [70, 1322, 2], [560, 1322, -2]][i];
        return (
          <div key={b} style={{ position: "absolute", left: pos[0], width: 450, top: pos[1], display: "flex", justifyContent: "center", transform: `rotate(${pos[2]}deg) scale(${(1.3 - 0.3 * a).toFixed(3)})`, opacity: Math.min(1, a * 2) }}>
            <div style={{ border: `4px solid ${ROUGE}`, borderRadius: 10, padding: "4px 14px 0", fontFamily: GOTHIC, fontSize: i >= 2 ? 36 : 46, lineHeight: 1.15, letterSpacing: "0.03em", color: ROUGE,
              textTransform: "uppercase", background: "rgba(251,246,234,.92)", whiteSpace: "nowrap" }}>✓ {b}</div>
          </div>
        );
      })}
    </>
  );
};

// ════════════════════════════════════════════════════════════════════════════════════════
// 4. L'alerte soldes : une enveloppe Goldeals Club arrive dans la boutique et s'ouvre
// ════════════════════════════════════════════════════════════════════════════════════════
export type TempsAlerte = { arrivee: number; ouvre: number; marques: number; taille: number; mail: number; appel: number };
export type ArticleAlerte = { src: string; remise: number };
export const AlerteEnveloppe: React.FC<{ t: TempsAlerte; articles: ArticleAlerte[]; marques: string[] }> = ({ t, articles, marques }) => {
  const f = useCurrentFrame();
  const vol = k(f, t.arrivee, 18, Easing.out(Easing.cubic));
  const ex = 540 + (1 - vol) * 700, ey = 805 - (1 - vol) * 300, er = (1 - vol) * 24 + balance(f, t.arrivee + 18, 2);
  const rabat = k(f, t.ouvre, 10, Easing.inOut(Easing.cubic)); // 0 fermé → 1 ouvert
  const carte = k(f, t.ouvre + 8, 14, Easing.out(Easing.back(1.3)));
  const appel = k(f, t.appel, 10, Easing.out(Easing.back(1.5)));
  // la banderole « Activez votre alerte gratuite » descend dès l'ouverture de l'enveloppe et reste jusqu'à l'écran final ;
  // à « Activez… » (voix), elle se gonfle légèrement pour relancer l'attention
  const banniere = k(f, t.ouvre + 4, 16, Easing.out(Easing.cubic));
  const relance = Math.sin(Math.PI * Math.min(1, Math.max(0, (f - t.appel) / 14)));
  const places: Array<[number, number, number]> = [[180, 540, -8], [900, 525, 7], [175, 765, 5], [905, 745, -6]];
  return (
    <>
      <Decor kicks={[t.ouvre, t.appel]}>
        {/* les articles qui sortent de l'enveloppe, avec leur étiquette de remise */}
        {articles.slice(0, 4).map((a, i) => {
          const s = k(f, t.ouvre + 10 + i * 4, 14, Easing.out(Easing.back(1.4)));
          const [x, y, r] = places[i];
          const X = 540 + (x - 540) * s, Y = 805 + (y - 805) * s;
          return s > 0 ? (
            <g key={i} transform={`translate(${X} ${Y}) rotate(${(r * s + balance(f, t.ouvre + 24 + i * 4, 2)).toFixed(2)}) scale(${(0.3 + 0.62 * s).toFixed(3)})`}>
              <image href={staticFile(a.src)} x={-150} y={-120} width={300} height={240} preserveAspectRatio="xMidYMid meet" />
            </g>
          ) : null;
        })}
        {/* l'enveloppe */}
        <g transform={`translate(${ex} ${ey}) rotate(${er.toFixed(2)})`} opacity={vol > 0.01 ? 1 : 0}>
          <rect x={-300 + 12} y={-190 + 14} width={600} height={380} rx={14} fill={ENCRE} opacity={0.3} />
          <rect x={-300} y={-190} width={600} height={380} rx={14} fill="#E3D5B4" stroke={NOIR} strokeWidth={5} />
          {/* liseré « par avion » aux couleurs de la boutique (sur la poche de devant) */}
          <defs><pattern id="liseré" width="48" height="48" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="24" height="48" fill={ROUGE} /><rect x="24" width="24" height="48" fill={PAPIER} /></pattern></defs>
          {/* le rabat ouvert, derrière la carte */}
          {rabat > 0.5 ? <g transform={`translate(0 -190) scale(1 ${(1 - 2 * rabat).toFixed(3)})`}><path d="M-300 0 L0 210 L300 0 Z" fill="#E6D7B6" stroke={NOIR} strokeWidth={5} strokeLinejoin="round" /></g> : null}
          {/* la carte qui sort */}
          <g transform={`translate(0 ${(-carte * 250).toFixed(1)})`} opacity={carte > 0.02 ? 1 : 0}>
            <rect x={-250} y={-170} width={500} height={300} rx={10} fill="#FBF6EA" stroke={OCRE} strokeWidth={4} />
            <text x={0} y={-108} textAnchor="middle" fontFamily={GOTHIC} fontSize={40} letterSpacing="5" fill={ROUGE}>ALERTE SOLDES · 6 JANVIER</text>
            <image href={staticFile(MOT.src)} x={-180} y={-80} width={360} height={360 / MOT.ratio} />
            <text x={0} y={30} textAnchor="middle" fontFamily={ITALIQUE} fontSize={34} fill={NOIR}>Votre sélection personnalisée</text>
          </g>
          {/* la poche de devant (la carte en sort) */}
          <path d="M-300 -150 L0 40 L300 -150 L300 176 Q300 190 286 190 L-286 190 Q-300 190 -300 176 Z" fill="#F7EFDC" stroke={NOIR} strokeWidth={5} strokeLinejoin="round" />
          <path d="M-300 -150 L0 40 L300 -150 L300 176 Q300 190 286 190 L-286 190 Q-300 190 -300 176 Z" fill="none" stroke="url(#liseré)" strokeWidth={14} opacity={0.9} />
          {/* le rabat fermé, par-dessus */}
          {rabat <= 0.5 ? <g transform={`translate(0 -190) scale(1 ${(1 - 2 * rabat).toFixed(3)})`}><path d="M-300 0 L0 210 L300 0 Z" fill="#EFE3C8" stroke={NOIR} strokeWidth={5} strokeLinejoin="round" /></g> : null}
          {/* le cachet de cire doré, « G » */}
          <g opacity={1 - rabat} transform="translate(0 20)">
            <circle r={46} fill={OCRE} stroke="#8a6224" strokeWidth={5} />
            <text y={20} textAnchor="middle" fontFamily={ITALIQUE} fontSize={56} fontWeight={700} fill="#5a3d12">G</text>
          </g>
        </g>
        {/* étiquettes de remise au premier plan, côté extérieur : jamais derrière la carte ni sous les icônes */}
        {articles.slice(0, 4).map((a, i) => {
          const s = k(f, t.ouvre + 14 + i * 4, 10, Easing.out(Easing.back(1.6)));
          const [x, y] = places[i];
          const tx = x < 540 ? x - 62 : x - 48, ty = y - 92;
          return s > 0 ? (
            <g key={`e${i}`} transform={`translate(${tx} ${ty}) rotate(${x < 540 ? -8 : 8}) scale(${s.toFixed(3)})`}>
              <rect x={-60} y={-31} width={120} height={62} rx={8} fill={ROUGE} stroke={NOIR} strokeWidth={3} />
              <text x={0} y={16} textAnchor="middle" fontFamily={GOTHIC} fontSize={46} fill={PAPIER}>−{a.remise} %</text>
            </g>
          ) : null;
        })}
      </Decor>
      {/* les arguments, un à un */}
      {/* les produits autour de l'enveloppe sont de vraies offres du moment, pas celles du 6 janvier */}
      <div style={{ position: "absolute", left: 0, right: 0, top: 1000, textAlign: "center", fontFamily: ITALIQUE, fontSize: 26, color: NOIR, opacity: 0.85 * k(f, t.ouvre + 26, 8) }}>Exemples d’offres du moment</div>
      <div style={{ position: "absolute", left: 60, right: 60, top: 1036, display: "flex", flexWrap: "wrap", justifyContent: "center", gap: 14, opacity: k(f, t.marques, 8) }}>
        <div style={{ width: "100%", textAlign: "center", fontFamily: GOTHIC, fontSize: 48, letterSpacing: "0.03em", color: NOIR }}><span style={{ color: ROUGE }}>✓</span> VOS MARQUES PRÉFÉRÉES</div>
        {marques.map((m, i) => (
          <div key={m} style={{ fontFamily: GOTHIC, fontSize: 40, padding: "4px 20px 0", borderRadius: 30, border: `3px solid ${NOIR}`, background: i === 0 ? NOIR : "#FBF6EA", color: i === 0 ? PAPIER : NOIR,
            opacity: k(f, t.marques + 4 + i * 3, 6), transform: `scale(${(0.8 + 0.2 * k(f, t.marques + 4 + i * 3, 6, Easing.out(Easing.back(2)))).toFixed(3)})` }}>{m.toUpperCase()}</div>
        ))}
      </div>
      <div style={{ position: "absolute", left: 60, right: 60, top: 1180, display: "flex", justifyContent: "center", alignItems: "flex-start", gap: 16, opacity: k(f, t.taille, 8) }}>
        <div style={{ fontFamily: GOTHIC, fontSize: 48, letterSpacing: "0.03em", color: NOIR, marginRight: 8 }}><span style={{ color: ROUGE }}>✓</span> DANS VOTRE TAILLE</div>
        {[["pointure", "42"], ["taille", "M"]].map(([l, v], i) => (
          <div key={l} style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 2 }}>
            <div style={{ width: 66, height: 66, display: "flex", alignItems: "center", justifyContent: "center", border: `3px solid ${NOIR}`, fontFamily: GOTHIC, fontSize: 42,
              background: "#FBF6EA", transform: `rotate(${i ? 4 : -4}deg) scale(${(0.7 + 0.3 * k(f, t.taille + 3 + i * 4, 6, Easing.out(Easing.back(2)))).toFixed(3)})` }}>{v}</div>
            <div style={{ fontFamily: ITALIQUE, fontSize: 22, color: NOIR }}>{l}</div>
          </div>
        ))}
      </div>
      <div style={{ position: "absolute", left: 60, right: 60, top: 1280, textAlign: "center", opacity: k(f, t.mail, 8) }}>
        <div style={{ fontFamily: GOTHIC, fontSize: 48, letterSpacing: "0.03em", color: NOIR }}><span style={{ color: ROUGE }}>✓</span> DIRECTEMENT PAR E-MAIL</div>
      </div>
      {/* la gratuité et l'unique e-mail, en tampon bien visible */}
      {(() => {
        const a = k(f, t.mail + 12, 7, Easing.out(Easing.back(2)));
        const fort = k(f, t.appel + 4, 10, Easing.out(Easing.back(1.8)));             // au moment de l'appel : le tampon devient rouge plein et grossit
        const lueur = f > t.appel + 14 ? 0.5 + 0.5 * Math.sin(((f - t.appel - 14) / 30) * TAU * 0.8) : 0;
        return a > 0 ? (
          <div style={{ position: "absolute", left: 0, right: 0, top: 1350, display: "flex", justifyContent: "center", opacity: Math.min(1, a * 2) }}>
            <div style={{ transform: `rotate(-2deg) scale(${(1.35 - 0.35 * a + 0.16 * fort).toFixed(3)})`, border: `5px solid ${ROUGE}`, borderRadius: 10, padding: "6px 26px 0",
              background: fort > 0.5 ? ROUGE : "rgba(251,246,234,.92)", boxShadow: fort > 0.5 ? `0 0 ${(18 + 16 * lueur).toFixed(0)}px rgba(232,72,72,${(0.35 + 0.3 * lueur).toFixed(2)}), 6px 7px 0 ${BORDEAUX}` : "none",
              fontFamily: GOTHIC, fontSize: 56, letterSpacing: "0.05em", color: fort > 0.5 ? PAPIER : ROUGE, whiteSpace: "nowrap" }}>GRATUIT · UN SEUL E-MAIL</div>
          </div>
        ) : null;
      })()}
      {/* l'appel à l'action */}
      {banniere > 0 ? (
        <div style={{ position: "absolute", left: 0, right: 0, top: 222, display: "flex", flexDirection: "column", alignItems: "center", gap: 6, opacity: Math.min(1, banniere * 1.6),
          transform: `translateY(${(-80 * (1 - banniere)).toFixed(1)}px) rotate(${(balance(f, t.ouvre + 18, 1.2)).toFixed(2)}deg) scale(${(1 + 0.07 * relance).toFixed(4)})`, transformOrigin: "50% 0%" }}>
          <div style={{ filter: `drop-shadow(7px 8px 0 ${BORDEAUX})` }}>
            <div style={{ background: ROUGE, color: PAPIER, fontFamily: GOTHIC, fontSize: 66, letterSpacing: "0.05em", padding: "8px 62px 2px", boxShadow: "inset 0 0 0 4px rgba(251,246,234,.55)",
              clipPath: "polygon(0 0, 100% 0, 96% 50%, 100% 100%, 0 100%, 4% 50%)" }}>ACTIVEZ VOTRE ALERTE <span style={{ color: "#F1C66B" }}>GRATUITE</span></div>
          </div>
          <div style={{ display: "flex", gap: 24, alignItems: "center" }}>
            <div style={{ fontFamily: GOTHIC, fontSize: 58, letterSpacing: "0.06em", color: NOIR, background: "rgba(251,246,234,.9)", padding: "0 14px" }}>GOLDEALSCLUB.COM</div>

          </div>
        </div>
      ) : null}
    </>
  );
};

// ── Composition d'aperçu : une scène à la fois, pour les images fixes et les extraits ──
export type ApercuProps = { scene: "galerie-a" | "galerie-b" | "signature-a" | "signature-b" | "parcours" | "alerte"; nbBoutiques: number; boutiques?: string[]; offre: OffreDemo; produits: string[]; articles: ArticleAlerte[]; marques: string[] };
export const ApercuPresentation: React.FC<ApercuProps> = ({ scene, nbBoutiques, boutiques, offre, produits, articles, marques }) => {
  // instants calés sur la voix (presentation-timeline.json, en images depuis le début de chaque scène)
  const tg: TempsGalerie = { jd: 5, snipes: 38, puma: 63, autres: 70, compteur: 106 }; // galerie : 141 images (4,7 s)
  const ts: TempsSignature = { rassemble: 0, preferees: 9, adresse: 59, site: 104 };
  const tp: TempsParcours = { deniche: 8, choisit: 43, clic: 69, marchand: 81, badges: 131 };
  const ta: TempsAlerte = { arrivee: 0, ouvre: 18, marques: 37, taille: 77, mail: 116, appel: 149 };
  return (
    <AbsoluteFill style={{ background: PAPIER }}>
      {scene === "galerie-a" ? <GalerieEnseignes t={tg} nbBoutiques={nbBoutiques} boutiques={boutiques} /> : null}
      {scene === "galerie-b" ? <TableauMagasin t={tg} nbBoutiques={nbBoutiques} /> : null}
      {scene === "signature-a" ? <SignatureCouronne t={ts} boutiques={boutiques} /> : null}
      {scene === "signature-b" ? <SignaturePlaque t={ts} /> : null}
      {scene === "parcours" ? <Parcours t={tp} offre={offre} produits={produits} /> : null}
      {scene === "alerte" ? <AlerteEnveloppe t={ta} articles={articles} marques={marques} /> : null}
    </AbsoluteFill>
  );
};
