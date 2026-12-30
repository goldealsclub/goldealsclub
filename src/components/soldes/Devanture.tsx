/**
 * « Une boutique, deux moments » (campagne des soldes d'hiver 2027, même concept que les deux vidéos).
 *
 * Avant le mercredi 6 janvier 8 h (heure de Paris) : la devanture vintage FERMÉE, la nuit. Enseigne
 * Goldeals Club dont les ampoules s'allument une à une, store rayé rouge et crème baissé sur la porte,
 * mannequin et sacs dans la vitrine, compte à rebours, bouton « Activer mon alerte soldes ».
 * Aucun produit, aucun prix, aucune remise : les soldes ne sont pas commencées.
 *
 * À 8 h pile (même page restée ouverte) : animation d'ouverture courte — clochette si le son est permis,
 * store qui se relève, enseigne qui s'illumine, la nuit qui laisse place au jour, rayons qui accélèrent,
 * compte à rebours qui disparaît, « C'est parti pour les soldes ! ». Puis les offres apparaissent.
 * Préférence « réduire les animations » : passage direct, sans animation.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import "./soldes.css";
import "./devanture.css";
import type { EtatCampagne } from "@/lib/campagne";
import { CompteARebours, Enseigne, useAlerteOuverte, useMedia } from "./AfficheSoldes";
import { DefsSoldes, dateLongue, textesSoldes } from "./elements";
import { useGender } from "@/lib/gender-context";
import { LOGOS_PARTENAIRES } from "@/lib/logos-partenaires";
import { nomBoutique } from "@/lib/boutiques";

/**
 * Animation d'ouverture à jouer ? Oui quand la page passe d'« avant » à « pendant » sous les yeux du
 * visiteur (8 h pile), ou en aperçu avec ?campagne=ouverture.
 */
export function useAnimationOuverture(etat: EtatCampagne | null): [boolean, () => void] {
  const precedente = useRef(etat?.phase);
  const [anim, setAnim] = useState(() => typeof window !== "undefined" && new URLSearchParams(window.location.search).get("campagne") === "ouverture");
  useEffect(() => {
    if (precedente.current === "avant" && etat && etat.phase !== "avant") setAnim(true);
    precedente.current = etat?.phase;
  }, [etat?.phase]); // eslint-disable-line react-hooks/exhaustive-deps
  const finir = useCallback(() => setAnim(false), []);
  // dès le rendu de 8 h 00 (sans attendre l'effet) : pas une image des offres avant l'animation
  const bascule = precedente.current === "avant" && !!etat && etat.phase !== "avant";
  return [anim || bascule, finir];
}

export const TEXTES_DEVANTURE = {
  titre: "Les soldes arrivent…",
  date: "Mercredi 6 janvier dès 8 h",
  cta: "Activer mon alerte soldes",
  rassure: "Gratuit · Un seul e-mail · Des offres dans votre taille",
  signature1: "Vos boutiques préférées.",
  signature2: "Une seule adresse.",
  concept: "Goldeals Club déniche pour vous les meilleures offres de sneakers, vêtements et accessoires auprès de ses boutiques partenaires.",
  ouvert: "C'est parti pour les soldes !",
  decouvrir: "Découvrir les soldes",
  pancarte1: "Fermé",
  pancarte2: "Ouverture mercredi 8 h",
};

/** Petite clochette de boutique (synthétisée), seulement si le navigateur autorise le son (le visiteur a déjà interagi). */
function clochette() {
  try {
    const nav = navigator as Navigator & { userActivation?: { hasBeenActive: boolean } };
    if (!nav.userActivation?.hasBeenActive) return;
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctx();
    if (ctx.state !== "running") { ctx.close(); return; }
    [0, 0.16].forEach((d, i) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = "sine"; o.frequency.value = i ? 1568 : 2093;
      g.gain.setValueAtTime(0.0001, ctx.currentTime + d);
      g.gain.exponentialRampToValueAtTime(0.12, ctx.currentTime + d + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + d + 1.1);
      o.connect(g).connect(ctx.destination); o.start(ctx.currentTime + d); o.stop(ctx.currentTime + d + 1.2);
    });
    window.setTimeout(() => ctx.close(), 1600);
  } catch { /* pas de son : tant pis */ }
}

/** Les logos officiels des boutiques présentes au catalogue, qui défilent lentement (immobiles si animations réduites). */
export function LogosDefilants({ titre }: { titre?: string }) {
  const { allDeals } = useGender();
  const logos = useMemo(() => {
    const presentes = new Set(allDeals.map((d) => nomBoutique(d.merchant).toLowerCase()));
    const l = LOGOS_PARTENAIRES.filter((x) => !allDeals.length || presentes.has(x.nom.toLowerCase()));
    return l.length ? l : LOGOS_PARTENAIRES;
  }, [allDeals]);
  return (
    <div className="sd-logos" aria-label={titre || "Nos boutiques partenaires"} role="group">
      {titre && <p className="sd-logos-titre">{titre}</p>}
      <div className="sd-logos-piste">
        <ul className="sd-logos-rang">
          {logos.map((l) => <li key={l.nom}><img src={l.src} alt={l.nom} loading="lazy" decoding="async" /></li>)}
        </ul>
        <ul className="sd-logos-rang" aria-hidden="true">
          {logos.map((l) => <li key={l.nom}><img src={l.src} alt="" loading="lazy" decoding="async" /></li>)}
        </ul>
      </div>
    </div>
  );
}

export default function Devanture({ etat, variante, ouverture = false, onOuvert }: {
  etat: EtatCampagne;
  variante: "accueil" | "page";
  /** joue l'animation d'ouverture (8 h pile, ou aperçu ?campagne=ouverture) */
  ouverture?: boolean;
  onOuvert?: () => void;
}) {
  const alerte = useAlerteOuverte();
  const reduit = useMedia("(prefers-reduced-motion: reduce)");
  const { loading } = useGender();
  const [ouvre, setOuvre] = useState(false);
  const fini = useRef(false);

  // L'animation attend que les offres soient chargées (elle ne se joue pas pendant un chargement qui saccade).
  useEffect(() => {
    if (!ouverture || fini.current || loading) return;
    if (reduit) { fini.current = true; onOuvert?.(); return; }
    clochette();
    const a = window.requestAnimationFrame(() => setOuvre(true));
    const b = window.setTimeout(() => { fini.current = true; onOuvert?.(); }, 3400);
    return () => { window.cancelAnimationFrame(a); window.clearTimeout(b); };
  }, [ouverture, reduit, onOuvert, loading]);

  const T = TEXTES_DEVANTURE;
  const Titre = variante === "page" ? "h1" : "h2";
  const versAlerte = (e: React.MouseEvent) => {
    const f = document.getElementById("alerte-soldes");
    if (!f) return;
    e.preventDefault();
    f.scrollIntoView({ behavior: reduit ? "auto" : "smooth", block: "start" });
    window.setTimeout(() => f.querySelector<HTMLElement>("input[type=email]")?.focus({ preventScroll: true }), reduit ? 0 : 600);
  };

  return (
    <section className="sd sd-dev" data-etat={ouvre ? "ouvre" : "ferme"} data-variante={variante} aria-labelledby="sd-dev-titre">
      <DefsSoldes />
      <div className="sd-rayons-cadre" aria-hidden="true"><div className="sd-dev-rayons-accel"><div className="sd-rayons" /></div></div>
      <div className="sd-dev-nuit" aria-hidden="true" />
      <div className="sd-dev-grille">
        <div className="sd-dev-texte">
          <p className="sd-presente sd-dev-presente"><img src="/campagne/logo-mot.png" alt="Goldeals Club" width={550} height={65} /> <span>présente</span></p>
          <div className="sd-dev-titres">
            <Titre id="sd-dev-titre" className="sd-dev-titre sd-dev-titre--ferme">{T.titre}</Titre>
            <p className="sd-dev-titre sd-dev-titre--ouvert" aria-hidden={!ouvre}>{ouvre ? T.ouvert : ""}</p>
          </div>
          <p className="sd-dev-date"><span className="sd-ruban">{T.date}</span></p>
          <div className="sd-dev-rebours">
            <CompteARebours cible={etat.debut} titre="Ouverture dans" t={textesSoldes("fr")} />
          </div>
          <div className="sd-dev-actions">
            {ouvre ? (
              <Link to="/soldes" className="sd-plaque sd-dev-cta">{T.decouvrir}</Link>
            ) : alerte ? (
              <a href="#alerte-soldes" onClick={versAlerte} className="sd-plaque sd-dev-cta"><span aria-hidden="true">🔔</span> {T.cta}</a>
            ) : (
              <Link to="/category/all" className="sd-plaque sd-dev-cta">Voir les bons plans du moment</Link>
            )}
            {!ouvre && alerte && <p className="sd-dev-rassure">{T.rassure}</p>}
          </div>
          <div className="sd-dev-signature">
            <p className="sd-dev-sig1">{T.signature1} <span>{T.signature2}</span></p>
            <p className="sd-dev-concept">{T.concept}</p>
            {variante === "accueil" && (
              <a href="#bons-plans-du-moment" className="sd-dev-lien" onClick={(e) => {
                const c = document.getElementById("bons-plans-du-moment");
                if (c) { e.preventDefault(); c.scrollIntoView({ behavior: reduit ? "auto" : "smooth", block: "start" }); }
              }}>Voir les bons plans du moment ↓</a>
            )}
          </div>
        </div>

        <div className="sd-dev-boutique" aria-hidden="true">
          <div className="sd-dev-enseigne"><Enseigne /></div>
          <div className="sd-dev-facade">
            <div className="sd-dev-auvent" />
            <div className="sd-dev-baies">
              <div className="sd-dev-vitrine">
                <div className="sd-dev-lumiere" />
                <img className="sd-dev-mannequin" src="/campagne/mannequin.webp" alt="" width={640} height={1285} decoding="async" fetchPriority="high" />
                <div className="sd-dev-reflet" />
              </div>
              <div className="sd-dev-porte">
                <div className="sd-dev-porte-vitre"><span className="sd-dev-poignee" /></div>
                <div className="sd-dev-rideau"><span className="sd-dev-rideau-barre" /></div>
                <div className="sd-dev-pancarte"><b>{T.pancarte1}</b><span>{T.pancarte2}</span></div>
              </div>
            </div>
            <div className="sd-dev-trottoir" />
          </div>
        </div>
      </div>
      <LogosDefilants titre="Nos boutiques partenaires" />
    </section>
  );
}
