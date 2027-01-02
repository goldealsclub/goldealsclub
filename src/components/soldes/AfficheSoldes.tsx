/**
 * Bannière de la campagne : affiche imprimée (titre, compte à rebours, boutons selon la phase),
 * deux produits mis en valeur à la fois (un sur téléphone) qui tournent lentement, et le
 * mannequin de vitrine avec ses sacs. Chaque produit est un composant unique : photo,
 * cordelette, étiquette, fiche de prix, boutique et liens bougent ensemble.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { suivreOffresMoment } from "@/lib/offres-moment";
import type { Deal } from "@/lib/data";
import type { EtatCampagne } from "@/lib/campagne";
import type { ArticleBanniere, OffreDetouree } from "@/lib/selection-soldes";
import LienOffre from "@/components/LienOffre";
import { AncienPrix, Etiquette, LienBoutique, Prix, Tampon, dateLongue, nomBoutique, type TexteSoldes, OutilsOffre } from "./elements";
import type { Lang } from "@/lib/i18n";
import { alerteOuverte, etatAlerteConnu } from "@/components/AlerteSoldes";

/** Le formulaire d'alerte n'est affiché que s'il est réellement ouvert (même test que le formulaire). */
export function useAlerteOuverte(): boolean {
  return useEtatAlerte() === true;
}
/** true / false une fois la réponse connue ; null pendant la vérification (premier chargement de la visite). */
export function useEtatAlerte(): boolean | null {
  const [ok, setOk] = useState<boolean | null>(() => etatAlerteConnu());
  useEffect(() => { let v = true; alerteOuverte().then((x) => v && setOk(x)); return () => { v = false; }; }, []);
  return ok;
}

const ROTATION_MS = 7000;

export function useMedia(q: string): boolean {
  const [ok, setOk] = useState(() => typeof window !== "undefined" && window.matchMedia(q).matches);
  useEffect(() => {
    const m = window.matchMedia(q);
    const f = () => setOk(m.matches);
    f();
    m.addEventListener("change", f);
    return () => m.removeEventListener("change", f);
  }, [q]);
  return ok;
}

/* ───────── Compte à rebours mécanique ───────── */
export function CompteARebours({ cible, titre, t }: { cible: Date; titre: string; t: TexteSoldes }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);
  const reste = Math.max(0, cible.getTime() - now);
  const s = Math.floor(reste / 1000);
  const blocs: [number, string][] = [[Math.floor(s / 86400), t.j], [Math.floor(s / 3600) % 24, t.h], [Math.floor(s / 60) % 60, t.m], [s % 60, t.s]];
  return (
    <div className="sd-rebours" role="timer" aria-label={`${titre} ${blocs.map(([v, l]) => `${v} ${l}`).join(", ")}`}>
      <p className="sd-rebours-titre" aria-hidden="true">{titre}</p>
      <div className="sd-rebours-ligne" aria-hidden="true">
        {blocs.map(([v, l], k) => (
          <div className="sd-bloc" key={k}>
            <div className="sd-volets">
              {String(v).padStart(2, "0").split("").map((c, i) => (
                <span className="sd-volet" key={i}><span key={c}>{c}</span></span>
              ))}
            </div>
            <span>{l}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ───────── Disposition d'un produit dans sa case (repère : largeur 100, hauteur 80) ───────── */
const Z = 80;
type Rect = { x: number; y: number; w: number; h: number };
function disposer(d: OffreDetouree, zh: number) {
  const r = d.ratio > 0 ? d.ratio : 1;
  const droite = d.talon !== "gauche"; // l'étiquette pend côté talon, hors de la silhouette
  let pw: number, ph: number;
  if (r < 0.9) { pw = 66; ph = pw * r; if (ph > zh * 0.56) { ph = zh * 0.56; pw = ph / r; } }
  else { ph = zh - 10; pw = ph / r; if (pw > 58) { pw = 58; ph = pw * r; } }
  const px = droite ? 3 : 100 - 3 - pw;
  const py = zh - 7 - ph;
  const p: Rect = { x: px, y: py, w: pw, h: ph };
  const a = d.attache || { x: 0.6, y: 0.05 };
  const A = { x: px + a.x * pw, y: py + a.y * ph };
  const tw = 25, th = (tw * 146) / 112;
  const g0 = droite ? px + pw : 0, g1 = droite ? 100 : px;
  const hx = Math.min(100 - tw / 2 - 1, Math.max(tw / 2 + 1, (g0 + g1) / 2));
  let hy = r < 0.9 ? py + 1 : py + ph * 0.28;
  hy = Math.max(4, Math.min(hy, zh - 3 - th));
  // Trou de l'étiquette à (0, 8) dans un repère de 112 × 146 dont l'origine est à (56, 8) du coin.
  const tag = { left: hx - tw / 2, top: hy - (16 / 146) * th, w: tw };
  const H = { x: hx, y: hy };
  const sens = droite ? 1 : -1;
  const corde = `M${A.x.toFixed(2)} ${A.y.toFixed(2)} C${(A.x + sens * 6).toFixed(2)} ${(A.y - 7).toFixed(2)} ${(H.x - sens * 10).toFixed(2)} ${(H.y - 9).toFixed(2)} ${H.x.toFixed(2)} ${H.y.toFixed(2)}`;
  return { p, tag, corde, A, zh, droite };
}

function ArticleEtiquete({ a, t, zh, etat, actif, pos }: { a: ArticleBanniere; t: TexteSoldes; zh: number; etat: string; actif: boolean; pos: number }) {
  const { deal, detour } = a;
  const g = useMemo(() => disposer(detour, zh), [detour, zh]);
  const remise = Math.round(deal.discount_percent ?? 0);
  const boutique = nomBoutique(deal.merchant);
  return (
    <article className="sd-article" data-etat={etat} data-actif={actif ? "1" : "0"} data-offre={deal.id} aria-label={`${deal.brand} ${deal.title}, ${deal.sale_price} €, −${remise} %, ${t.chez} ${boutique}`}>
      <div className="sd-zone" style={{ height: `${g.zh}cqw` }}>
        <span className="sd-contact" style={{ left: `${g.p.x + g.p.w * 0.08}cqw`, width: `${g.p.w * 0.84}cqw`, top: `${g.p.y + g.p.h - 2.4}cqw` }} />
        <LienOffre offre={deal} emplacement="banniere-soldes" zone="photo" style={{ left: `${g.p.x}cqw`, top: `${g.p.y}cqw`, width: `${g.p.w}cqw`, height: `${g.p.h}cqw` }} tabIndex={-1} ariaHidden>
          <img className="sd-photo" style={detour.brut ? { filter: "none", mixBlendMode: "multiply" } : undefined} src={detour.image} alt="" width={900} height={Math.round(900 * detour.ratio)} loading={pos < 2 ? "eager" : "lazy"} decoding="async" draggable={false} />
        </LienOffre>
        <svg className="sd-cordon" viewBox={`0 0 100 ${g.zh}`} preserveAspectRatio="none" aria-hidden="true">
          <path d={g.corde} fill="none" stroke="rgba(42,34,26,.22)" strokeWidth="3" transform="translate(.6 1.2)" vectorEffect="non-scaling-stroke" />
          <path d={g.corde} fill="none" stroke="#2A221A" strokeWidth="2.2" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
          <path d={g.corde} fill="none" stroke="#b9a586" strokeWidth="0.9" strokeDasharray="1.5 2.2" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
          <circle cx={g.A.x} cy={g.A.y} r="0.9" fill="#2A221A" />
        </svg>
        <div className="sd-etiquette" style={{ left: `${g.tag.left}cqw`, top: `${g.tag.top}cqw`, width: `${g.tag.w}cqw`, ["--r0" as string]: g.droite ? "4deg" : "-4deg" }}>
          <Etiquette remise={remise} />
        </div>
      </div>
      <div className="sd-fiche">
        <Tampon verifie={!!detour.prixVerifie} rotation={-10} style={{ position: "absolute", right: 8, top: 8, width: 66 }} />
        <span className="sd-chez" style={{ paddingRight: 70 }}>{t.chez} <b>{boutique}</b></span>
        <LienOffre offre={deal} emplacement="banniere-soldes" zone="titre" className="sd-nom" style={{ paddingRight: 64 }}>
          <span style={{ fontStyle: "normal", fontFamily: "'SD Jost', sans-serif", fontWeight: 700 }}>{deal.brand}</span> {deal.title.replace(new RegExp(`^${deal.brand}\\s+`, "i"), "")}
        </LienOffre>
        {/* le prix mène aussi à l'offre chez la boutique (02/01/2027) */}
        <LienOffre offre={deal} emplacement="banniere-soldes" zone="prix" className="sd-prix-ligne sd-lien-prix" tabIndex={-1} ariaHidden>
          <Prix valeur={Number(deal.sale_price)} />
          {deal.original_price ? <AncienPrix valeur={Number(deal.original_price)} /> : null}
          <span className="sd-vh sd-remise">−{remise} %</span>
        </LienOffre>
        <LienBoutique deal={deal} source="banniere-soldes" className="sd-plaque">{t.voirChez} {boutique}</LienBoutique>
        <OutilsOffre deal={deal} emplacement="banniere-soldes" t={t} />
      </div>
    </article>
  );
}

/* ───────── Enseigne lumineuse (vrai logo) ───────── */
export function Enseigne() {
  const pts: [number, number][] = [];
  for (let i = 0; i < 7; i++) pts.push([(i / 6) * 100, 0]);
  for (let i = 1; i < 3; i++) pts.push([100, (i / 3) * 100]);
  for (let i = 6; i >= 0; i--) pts.push([(i / 6) * 100, 100]);
  for (let i = 2; i >= 1; i--) pts.push([0, (i / 3) * 100]);
  return (
    <div className="sd-enseigne" aria-hidden="true">
      <img className="sd-enseigne-logo" src="/campagne/logo-mot.png" alt="" width={550} height={65} />
      <div className="sd-ampoules">
        {pts.map(([x, y], i) => <span key={i} className="sd-ampoule" style={{ left: `${x}%`, top: `${y}%`, animationDelay: `${0.4 + i * 0.12}s` }} />)}
      </div>
    </div>
  );
}

export default function AfficheSoldes({ etat, articles, deals, lang, t }: { etat: EtatCampagne; articles: ArticleBanniere[]; deals: Deal[]; lang: Lang; t: TexteSoldes }) {
  const alerte = useAlerteOuverte();
  const mobile = useMedia("(max-width: 767px)");
  const tablette = useMedia("(max-width: 1100px)");
  // Hauteur de la zone produit (en % de la largeur de la case) : plus basse sur tablette et téléphone.
  const zh = mobile ? 60 : tablette ? 64 : Z;
  const reduit = useMedia("(prefers-reduced-motion: reduce)");
  const parVue = mobile ? 1 : 2;
  const pages = Math.max(1, Math.ceil(articles.length / parVue));
  const [page, setPage] = useState(0);
  const [transition, setTransition] = useState<"" | "sortie" | "entree">("");
  const [pause, setPause] = useState(false);
  const minuteur = useRef<number>();

  useEffect(() => { setPage(0); }, [parVue, articles.length]);

  const aller = useCallback((p: number) => {
    if (reduit) { setPage(((p % pages) + pages) % pages); return; }
    setTransition("sortie");
    window.clearTimeout(minuteur.current);
    minuteur.current = window.setTimeout(() => {
      setPage(((p % pages) + pages) % pages);
      setTransition("entree");
      requestAnimationFrame(() => requestAnimationFrame(() => setTransition("")));
    }, 480);
  }, [pages, reduit]);

  useEffect(() => {
    if (pause || reduit || pages < 2 || document.documentElement.hasAttribute("data-recette-gel")) return;
    const id = window.setInterval(() => aller(page + 1), ROTATION_MS);
    return () => window.clearInterval(id);
  }, [pause, reduit, pages, page, aller]);
  useEffect(() => () => window.clearTimeout(minuteur.current), []);

  const visibles = useMemo(() => {
    if (!articles.length) return [];
    const res: ArticleBanniere[] = [];
    for (let k = 0; k < parVue && k < articles.length; k++) res.push(articles[(page * parVue + k) % articles.length]);
    return res;
  }, [articles, page, parVue]);

  // Glissement horizontal sur téléphone
  const depart = useRef<number | null>(null);
  const nbBoutiques = useMemo(() => new Set(deals.map((d) => nomBoutique(d.merchant).toLowerCase())).size, [deals]);
  const saison = etat.saison === "hiver" ? t.hiver : t.ete;

  const titreRebours = etat.phase === "avant" ? t.lancement : etat.phase === "fin" ? t.finDans : null;
  // fin : compte à rebours jusqu'à minuit (dernier jour inclus), pas 23 h 59
  const cible = etat.phase === "avant" ? etat.debut : new Date(etat.fin.getTime() + 60000);
  const ruban = etat.phase === "avant"
    ? `${dateLongue(etat.debut, lang)}, 8 h`
    : etat.phase === "pendant" ? `${lang === "fr" ? "jusqu'au " : ""}${dateLongue(etat.fin, lang)}` : `${lang === "fr" ? "fin le " : ""}${dateLongue(etat.fin, lang)}`;

  const defiler = (e: React.MouseEvent, id: string) => {
    e.preventDefault();
    document.getElementById(id)?.scrollIntoView({ behavior: reduit ? "auto" : "smooth", block: "start" });
  };

  return (
    <section className="sd-affiche" aria-labelledby="sd-titre-soldes">
      <div className="sd-rayons-cadre" aria-hidden="true"><div className="sd-rayons" /></div>
      <div className="sd-affiche-grille">
        <div className="sd-titre">
          <p className="sd-presente"><img src="/campagne/logo-mot.png" alt="Goldeals Club" width={550} height={65} /> <span>{t.presente}</span></p>
          <h1 id="sd-titre-soldes" style={{ margin: 0 }}>
            <span className="sd-mot-soldes" style={{ display: "block" }}>{t.soldes}</span>
            <span className="sd-saison">{saison} {etat.annee}</span>
          </h1>
        </div>
        <div className="sd-ruban-zone"><span className="sd-ruban">{ruban}</span></div>

        <div className="sd-rebours-zone">
          {titreRebours ? <CompteARebours cible={cible} titre={titreRebours} t={t} /> : <p className="sd-info">✦ {t.demarques}</p>}
        </div>

        <div className="sd-actions-zone">
          <div className="sd-actions">
            {etat.phase === "avant" && (<>
              <Link to="/category/all" onClick={() => suivreOffresMoment("affiche_accueil")} className="sd-plaque">{t.voirPromos}</Link>
              <a href="#vitrine" onClick={(e) => defiler(e, "vitrine")} className="sd-plaque sd-plaque--clair">{t.decouvrir}</a>
              {alerte && <a href="#alerte-soldes" onClick={(e) => defiler(e, "alerte-soldes")} className="sd-plaque sd-plaque--clair">🔔 {t.alerte}</a>}
            </>)}
            {/* Soldes ouverts : « Découvrir les soldes → » (rouge) et « Voir toutes les offres » (crème) */}
            {(etat.phase === "pendant" || etat.phase === "fin") && (<>
              <Link to="/soldes" className="sd-plaque sd-plaque--rouge sd-plaque--grand">{etat.phase === "fin" ? t.derniereChance : t.decouvrirSoldes} <ArrowRight className="sd-plaque-fleche" aria-hidden="true" strokeWidth={2.4} /></Link>
              <Link to="/category/all" onClick={() => suivreOffresMoment("affiche_accueil")} className="sd-plaque sd-plaque--creme sd-plaque--grand">{t.toutes} <ArrowRight className="sd-plaque-fleche" aria-hidden="true" strokeWidth={2.4} /></Link>
            </>)}
          </div>
          <p className="sd-stats"><b>{deals.length.toLocaleString("fr-FR")}</b> {t.offres} · <b>{nbBoutiques}</b> {t.boutiques} · {t.actualisees}</p>
        </div>

        <div
          className="sd-scene"
          onMouseEnter={() => setPause(true)}
          onMouseLeave={() => setPause(false)}
          onFocusCapture={() => setPause(true)}
          onBlurCapture={() => setPause(false)}
          onPointerDown={(e) => { if (e.pointerType !== "mouse") { depart.current = e.clientX; setPause(true); } }}
          onPointerUp={(e) => {
            if (depart.current == null) return;
            const dx = e.clientX - depart.current;
            depart.current = null;
            if (Math.abs(dx) > 40) aller(page + (dx < 0 ? 1 : -1));
          }}
          aria-roledescription="carrousel"
          aria-label={t.vitrine}
        >
          <div className="sd-scene-grille" aria-live={pause ? "polite" : "off"}>
            {visibles.map((a, k) => (
              <ArticleEtiquete key={`${a.deal.id}-${page}`} a={a} t={t} zh={zh} etat={transition} actif pos={k} />
            ))}
          </div>
          {pages > 1 && (
            <div className="sd-pastilles" role="tablist" aria-label={t.page}>
              {Array.from({ length: pages }, (_, i) => (
                <button key={i} type="button" role="tab" aria-current={i === page ? "true" : "false"} aria-selected={i === page} aria-label={`${t.page} ${i + 1} / ${pages}`} onClick={() => { setPause(true); aller(i); }} />
              ))}
            </div>
          )}
        </div>

        <div className="sd-mannequin" aria-hidden="true">
          <Enseigne />
          <img className="sd-mannequin-img" src="/campagne/mannequin.webp" alt="" width={640} height={1285} decoding="async" />
        </div>
      </div>
    </section>
  );
}
