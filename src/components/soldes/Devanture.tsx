/**
 * « Une boutique, deux moments » (campagne des soldes d'hiver 2027, même concept que les deux vidéos).
 *
 * Avant le mercredi 6 janvier 8 h (heure de Paris) : la devanture vintage FERMÉE, la nuit. Enseigne
 * Goldeals Club dont les ampoules s'allument une à une, store rayé rouge et crème baissé sur la porte,
 * mannequin et sacs dans la vitrine, compte à rebours, bouton « Activer mon alerte soldes ».
 * Les logos des partenaires défilent dans le bandeau de l'en-tête (une seule fois sur la page).
 * Aucun produit, aucun prix, aucune remise : les soldes ne sont pas commencées.
 *
 * À 8 h pile (même page restée ouverte) : animation d'ouverture courte — clochette si le son est permis,
 * store qui se relève, enseigne qui s'illumine, la nuit qui laisse place au jour, rayons qui accélèrent,
 * compte à rebours qui disparaît, « C'est parti pour les soldes ! ». Puis les offres apparaissent — seulement
 * quand le catalogue d'après 8 h est publié et chargé (src/lib/catalogue-soldes.ts) ; en attendant, la
 * boutique reste ouverte, de jour, avec « Les offres arrivent dans quelques instants… ».
 * Préférence « réduire les animations » : passage direct, sans animation.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import "./soldes.css";
import "./devanture.css";
import type { EtatCampagne } from "@/lib/campagne";
import { CompteARebours, Enseigne, useEtatAlerte, useMedia } from "./AfficheSoldes";
import { DefsSoldes, dateLongue, textesSoldes } from "./elements";
import { allerVers } from "@/lib/defilement";
import { trackEvent } from "@/lib/track-event";
import { sourceVisite } from "@/lib/track-click";
import { useGender } from "@/lib/gender-context";
import { ArrowRight, BellRing, Check } from "lucide-react";
import { alerteDejaActivee, EVT_ALERTE_ACTIVEE } from "@/components/AlerteSoldes";
import CompteurOffres from "@/components/CompteurOffres";
import { suivreOffresMoment } from "@/lib/offres-moment";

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
  offres: "Voir les offres du moment",
  toutes: "Voir toutes les offres",
  offresNote: "Les promotions habituelles de nos boutiques, hors sélection des soldes.",
  rassure: "Gratuit, sans inscription · Achat directement chez la boutique partenaire",
  signature1: "Vos boutiques préférées.",
  signature2: "Une seule adresse.",
  concept: "Goldeals Club déniche pour vous les meilleures offres de sneakers, vêtements et accessoires auprès de ses boutiques partenaires.",
  ouvert: "C'est parti pour les soldes !",
  decouvrir: "Découvrir les soldes",
  // Pancarte de la porte : « Soldes · ouverture le 6 janvier dès 8 h » (et non « Fermé » : le site, lui, est ouvert)
  pancarte1: "Soldes",
  pancarte2: "Ouverture le 6 janvier",
  pancarte3: "Dès 8 h",
  attente1: "Nous vérifions les dernières offres de nos boutiques partenaires pour vous dénicher les meilleures affaires.",
  attente2: "Les offres arrivent dans quelques instants…",
  retard1: "Nos boutiques partenaires mettent encore à jour leurs prix des soldes : la vérification prend un peu plus de temps que prévu.",
  retard2: "Cette page s'actualisera toute seule dès que les offres seront prêtes.",
  retardAlerte: "Recevoir la sélection par e-mail",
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

export default function Devanture({ etat, variante, ouverture = false, onOuvert, attente }: {
  etat: EtatCampagne;
  variante: "accueil" | "page";
  /** joue l'animation d'ouverture (8 h pile, ou aperçu ?campagne=ouverture) */
  ouverture?: boolean;
  onOuvert?: () => void;
  /** soldes ouvertes, mais catalogue d'après 8 h pas encore prêt : boutique ouverte, offres en attente */
  attente?: "attente" | "retard";
}) {
  const etatAlerte = useEtatAlerte();
  // Alerte déjà activée dans ce navigateur : pas de second appel à s'inscrire, les offres passent en premier.
  const [activee, setActivee] = useState(alerteDejaActivee);
  useEffect(() => { const f = () => setActivee(true); window.addEventListener(EVT_ALERTE_ACTIVEE, f); return () => window.removeEventListener(EVT_ALERTE_ACTIVEE, f); }, []);
  const alerte = etatAlerte === true && !activee;
  const reduit = useMedia("(prefers-reduced-motion: reduce)");
  const { loading } = useGender();
  const [ouvre, setOuvre] = useState(() => !!attente && !ouverture);
  const fini = useRef(false);
  // Arrivée sur la page après 8 h alors que le catalogue n'est pas prêt : boutique directement ouverte (de jour).
  useEffect(() => { if (attente && !ouverture) setOuvre(true); }, [attente, ouverture]);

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
    trackEvent("alerte_cta", { metadata: { emplacement: `devanture_${variante}`, src: sourceVisite() || null } });
    allerVers(f, reduit);
  };

  return (
    <section className="sd sd-dev" data-etat={ouvre ? "ouvre" : "ferme"} data-attente={ouvre && attente ? attente : undefined} data-variante={variante} aria-labelledby="sd-dev-titre">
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
            {ouvre && attente ? (
              <div className="sd-dev-attente" role="status" aria-live="polite">
                <p className="sd-dev-attente-texte">{attente === "retard" ? T.retard1 : T.attente1}</p>
                <p className="sd-dev-attente-arrivee">
                  <span>{attente === "retard" ? T.retard2 : T.attente2}</span>
                  <span className="sd-dev-points sd-dev-points--ligne" aria-hidden="true"><i /><i /><i /></span>
                </p>
              </div>
            ) : null}
            {/* Deux choix, côte à côte sur ordinateur, l'un sous l'autre au téléphone :
                l'alerte (ou les soldes) en rouge, les offres du moment (/category/all) en crème. */}
            <div className="sd-dev-boutons">
              {ouvre && attente ? (
                attente === "retard" && alerte ? <a href="#alerte-soldes" onClick={versAlerte} className="sd-plaque sd-dev-cta"><BellRing className="sd-dev-icone" aria-hidden="true" strokeWidth={2.2} /> {T.retardAlerte}</a> : null
              ) : ouvre ? (
                variante === "accueil" ? <Link to="/soldes" className="sd-plaque sd-dev-cta">{T.decouvrir} <ArrowRight className="sd-dev-fleche" aria-hidden="true" strokeWidth={2.4} /></Link> : null
              ) : alerte ? (
                <a href="#alerte-soldes" onClick={versAlerte} className="sd-plaque sd-dev-cta"><BellRing className="sd-dev-icone" aria-hidden="true" strokeWidth={2.2} /> {T.cta}</a>
              ) : activee && etatAlerte !== null ? (
                <p className="sd-dev-activee" role="status"><Check className="sd-dev-icone" aria-hidden="true" strokeWidth={3} /> Votre alerte soldes est activée</p>
              ) : etatAlerte === null ? (
                // vérification du service d'alerte (premier chargement) : place réservée, aucun bouton qui apparaît puis disparaît
                <span className="sd-plaque sd-dev-cta sd-dev-cta--attente" aria-busy="true" aria-label="Chargement">
                  <span className="sd-dev-cta-fantome" aria-hidden="true"><BellRing className="sd-dev-icone" strokeWidth={2.2} /> {T.cta}</span>
                  <span className="sd-dev-points" aria-hidden="true"><i /><i /><i /></span>
                </span>
              ) : null}
              {/* Alerte indisponible, fermée ou déjà activée : les offres du moment deviennent le bouton principal (pas de doublon). */}
              <Link
                to="/category/all"
                onClick={() => suivreOffresMoment(ouvre && attente ? "attente_catalogue" : `devanture_${variante}`)}
                className={`sd-plaque sd-dev-cta ${!ouvre && (etatAlerte === false || activee) ? "" : "sd-dev-cta--creme"}`}
              >
                {ouvre && !attente ? T.toutes : T.offres} <ArrowRight className="sd-dev-fleche" aria-hidden="true" strokeWidth={2.4} />
              </Link>
            </div>
            {ouvre && attente ? <p className="sd-dev-offres-note">{T.offresNote}</p> : null}
            <CompteurOffres className="sd-dev-compteur" court />
            {!ouvre && <p className="sd-dev-rassure">{T.rassure}</p>}
          </div>
          <div className="sd-dev-signature">
            <p className="sd-dev-sig1">{T.signature1} <span>{T.signature2}</span></p>
            <p className="sd-dev-concept">{T.concept}</p>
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
                <div className="sd-dev-pancarte"><b>{T.pancarte1}</b><span>{T.pancarte2}</span><span className="sd-dev-pancarte-heure">{T.pancarte3}</span></div>
              </div>
            </div>
            <div className="sd-dev-trottoir" />
          </div>
        </div>
      </div>
    </section>
  );
}
