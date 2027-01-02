/**
 * Haut de la page /soldes pendant les soldes : la suite directe de la publicité « C'est parti pour les soldes ! ».
 * Le visiteur retrouve tout de suite les cinq offres de la vidéo (rubrique « Vus dans notre pub »), dans le même
 * ordre, avec les mêmes photos et les mêmes boutiques, au prix réel du jour (voir src/lib/pub-soldes.ts).
 * Puis la promesse de Goldeals Club, les éléments de réassurance et l'accès à toutes les soldes.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import "./soldes.css";
import type { Deal } from "@/lib/data";
import type { EtatCampagne } from "@/lib/campagne";
import { lignesPub, pubVisible, referenceIncertaine, remiseAffichee, useConfigPub, type LignePub } from "@/lib/pub-soldes";
import { trackEvent } from "@/lib/track-event";
import { CONSENT_EVENT, hasAnalyticsConsent } from "@/lib/cookie-consent";
import { AncienPrix, DefsSoldes, LienBoutique, Prix, Tampon, dateLongue, nomBoutique, OutilsOffre, textesSoldes } from "./elements";

const ASSURANCES = [
  "Service gratuit",
  "Sans surcoût",
  "Achat et paiement directement chez le partenaire",
  "Offres actualisées quotidiennement",
  "Boutiques partenaires identifiées",
];

/** « 204L » seul ne dit rien : la marque est ajoutée quand le titre de la boutique ne la contient pas. */
const nomAlternative = (d: Deal) => (d.brand && !String(d.title).toLowerCase().includes(String(d.brand).toLowerCase()) ? `${d.brand} ${d.title}` : d.title);

/** Tailles triées ; au-delà de 8 (Puma : 15 pointures), un intervalle « 35.5 à 47 » qui tient sur une ligne. */
export function resumeTailles(sizes: unknown): { n: number; texte: string; complet: string } | null {
  if (!Array.isArray(sizes) || sizes.length === 0) return null;
  const liste = [...new Set(sizes.map(String))];
  const num = (t: string) => Number(t.replace(",", "."));
  const numeriques = liste.every((t) => Number.isFinite(num(t)));
  if (numeriques) liste.sort((a, b) => num(a) - num(b));
  const complet = liste.join(", ");
  if (liste.length <= 8 || !numeriques) return { n: liste.length, texte: complet, complet };
  return { n: liste.length, texte: `du ${liste[0]} au ${liste[liste.length - 1]}`, complet };
}

function CartePub({ ligne, rang, total = 0 }: { ligne: LignePub; rang: number; total?: number }) {
  const { pub, deal, etat, alternatives } = ligne;
  const vedette = pub.role === "vedette";
  const tailles = resumeTailles(deal?.sizes);
  const source = `vus_dans_notre_pub_${rang + 1}`;
  const nom = `${pub.marque} ${pub.nom}`;
  if (!deal || etat === "indisponible") {
    return (
      <article className={`sd-pub-carte sd-pub-carte--epuisee${vedette ? " sd-pub-carte--vedette" : ""}`} data-etat="indisponible">
        <div className="sd-pub-photo"><img src={pub.image} alt="" loading={vedette ? "eager" : "lazy"} width={600} height={600} /></div>
        <div className="sd-pub-infos">
          <p className="sd-pub-marque">{nom}</p>
          {/* Absente du catalogue ≠ rupture confirmée chez la boutique (02/01/2027) */}
          <p className="sd-pub-epuisee">Offre actuellement indisponible chez {pub.boutique}</p>
          {alternatives.length ? (
            <div className="sd-pub-alternatives">
              <p>À la place :</p>
              {alternatives.map((d) => (
                <LienBoutique key={d.id} deal={d} source={`${source}_alternative`} className="sd-pub-alt">
                  <span>{nomAlternative(d)}</span>
                  <span className="sd-pub-alt-prix">{Number(d.sale_price).toLocaleString("fr-FR", { minimumFractionDigits: 2 })} € · {nomBoutique(d.merchant)}</span>
                </LienBoutique>
              ))}
            </div>
          ) : null}
        </div>
      </article>
    );
  }
  const prix = Number(deal.sale_price);
  // prix de référence incertain (Puma FR) : ni prix barré ni pourcentage sur la vitrine de la pub
  // ni prix barré ni pourcentage si la vidéo montre le prix seul (pub-soldes.json → video.sansAncien)
  const sansAncien = !!(pub as { video?: { sansAncien?: boolean } }).video?.sansAncien || !!referenceIncertaine(deal.id);
  const ancien = sansAncien ? 0 : Number(deal.original_price);
  const remise = sansAncien ? null : remiseAffichee(prix, ancien, deal.id);
  return (
    <article className={`sd-pub-carte${vedette ? " sd-pub-carte--vedette" : ""}`} data-etat={etat} data-offre-pub={deal.id} data-rang={rang + 1}>
      {vedette ? <span className="sd-pub-badge-vedette">★ Offre vedette</span> : <span className="sd-pub-rang">Offre {rang}/{total || rang}</span>}
      <LienBoutique deal={deal} source={source} zone="photo" className="sd-pub-photo">
        <img src={pub.image} alt={nom} loading={vedette ? "eager" : "lazy"} fetchPriority={vedette ? "high" : "auto"} width={600} height={600} />
        {remise ? <Tampon remise={remise} verifie={deal.verif === "partenaire"} className="sd-pub-tampon" /> : null}
      </LienBoutique>
      <div className="sd-pub-infos">
        {/* Marque, nom et prix mènent aussi à l'offre chez la boutique, comme dans le catalogue (02/01/2027) */}
        <LienBoutique deal={deal} source={source} zone="titre" className="sd-pub-lien">
          <p className="sd-pub-marque">{pub.marque}</p>
          <p className="sd-pub-nom">{pub.nom}</p>
        </LienBoutique>
        <p className="sd-pub-chez">chez <strong>{nomBoutique(deal.merchant)}</strong></p>
        <LienBoutique deal={deal} source={source} zone="prix" className="sd-pub-lien sd-pub-lien--prix">
          <div className="sd-pub-prix">
            {ancien > prix ? <AncienPrix valeur={ancien} /> : null}
            <Prix valeur={prix} />
          </div>
        </LienBoutique>
        {/* Tailles vendues à ce prix, quand la boutique les indique (Napapijri : XS, S et M seulement) */}
        {/* ligne des tailles toujours réservée sur les cartes secondaires : prix et boutons alignés d'une carte à l'autre */}
        {tailles ? (
          <p className="sd-pub-tailles" title={tailles.complet}>
            {/* « à ce prix » seulement quand le flux l'a vérifié taille par taille (sinon : tailles indiquées par la boutique) */}
            {(deal as Deal & { tailles_au_prix?: boolean }).tailles_au_prix
              ? `${tailles.n === 1 ? "Taille" : "Tailles"} à ce prix : ${tailles.texte}`
              : `${tailles.n === 1 ? "Taille disponible" : "Tailles disponibles"} : ${tailles.texte}`}
          </p>
        ) : vedette ? null : <p className="sd-pub-tailles" aria-hidden="true">&nbsp;</p>}
        {etat === "baisse" ? <p className="sd-pub-note">Encore moins cher que dans notre pub !</p> : null}
        {etat === "hausse" ? <p className="sd-pub-note">Prix relevé par la boutique depuis notre pub (il était de {pub.prix.toLocaleString("fr-FR", { minimumFractionDigits: pub.prix % 1 ? 2 : 0 })} €).</p> : null}
        {etat === "hausse" && alternatives.length ? (
          <div className="sd-pub-alternatives sd-pub-alternatives--hausse">
            <p>Au prix de notre pub ou moins :</p>
            {alternatives.map((d) => (
              <LienBoutique key={d.id} deal={d} source={`${source}_alternative`} className="sd-pub-alt">
                <span>{nomAlternative(d)}</span>
                <span className="sd-pub-alt-prix">{Number(d.sale_price).toLocaleString("fr-FR", { minimumFractionDigits: 2 })} € · {nomBoutique(d.merchant)}</span>
              </LienBoutique>
            ))}
          </div>
        ) : null}
        <LienBoutique deal={deal} source={source} className="sd-pub-voir">Voir l'offre</LienBoutique>
        <OutilsOffre deal={deal} emplacement={source} t={textesSoldes("fr")} className="sd-outils sd-outils--pub" />
      </div>
    </article>
  );
}

/** Les autres offres (3 aujourd'hui) : carrousel au doigt sur téléphone (indication + points de progression), rangée de N colonnes sur ordinateur, calée sur la largeur de l'offre vedette. */
function AutresOffres({ lignes }: { lignes: LignePub[] }) {
  const rail = useRef<HTMLDivElement>(null);
  const [actif, setActif] = useState(0);
  useEffect(() => {
    const el = rail.current;
    if (!el) return;
    let image = 0;
    const suivre = () => {
      cancelAnimationFrame(image);
      image = requestAnimationFrame(() => {
        const cartes = [...el.children] as HTMLElement[];
        if (!cartes.length) return;
        const g = el.getBoundingClientRect().left;
        let meilleur = 0, ecart = Infinity;
        cartes.forEach((c, i) => { const e = Math.abs(c.getBoundingClientRect().left - g); if (e < ecart) { ecart = e; meilleur = i; } });
        // tout au bout du rail, la dernière carte est entièrement visible : point final allumé
        if (el.scrollLeft + el.clientWidth >= el.scrollWidth - 4) meilleur = cartes.length - 1;
        setActif(meilleur);
      });
    };
    el.addEventListener("scroll", suivre, { passive: true });
    return () => { el.removeEventListener("scroll", suivre); cancelAnimationFrame(image); };
  }, []);
  const aller = (i: number) => {
    const el = rail.current, c = el?.children[i] as HTMLElement | undefined;
    if (el && c) el.scrollTo({ left: c.offsetLeft - el.offsetLeft - 2, behavior: "smooth" });
  };
  return (
    <div className="sd-pub-carrousel">
      <p className="sd-pub-glisser" aria-hidden="true">Glissez pour découvrir les autres offres <span>→</span></p>
      <div className="sd-pub-autres" role="list" aria-label="Les autres offres de la publicité" ref={rail} style={{ ["--n-pub" as string]: lignes.length }}>
        {lignes.map((l, i) => <div role="listitem" key={l.pub.id}><CartePub ligne={l} rang={i + 1} total={lignes.length} /></div>)}
      </div>
      <div className="sd-pub-points" role="group" aria-label="Choisir une offre">
        {lignes.map((l, i) => (
          <button key={l.pub.id} type="button" className={i === actif ? "actif" : undefined} aria-label={`Offre ${i + 1} sur ${lignes.length} : ${l.pub.marque}`}
            aria-current={i === actif ? "true" : undefined} onClick={() => aller(i)} />
        ))}
      </div>
    </div>
  );
}

export default function PubSoldes({ etat, deals }: { etat: EtatCampagne; deals: Deal[] }) {
  const config = useConfigPub();
  const lignes = useMemo(() => lignesPub(config, deals), [config, deals]);
  const visible = pubVisible(config, new Date(), etat.apercu) && lignes.length > 0 && deals.length > 0;
  const boutiques = useMemo(() => new Set(deals.map((d) => nomBoutique(d.merchant).toLowerCase())).size, [deals]);
  const zone = useRef<HTMLDivElement>(null);

  // Vues de chaque offre (une fois par visite) : comptée seulement quand la carte est visible à 50 % au moins
  // (le carrousel du téléphone compris) ET que le visiteur a accepté la mesure d'audience. Sans accord,
  // rien n'est compté ni marqué comme vu : la vue sera comptée si l'accord arrive ensuite.
  useEffect(() => {
    if (!visible || !zone.current || typeof IntersectionObserver === "undefined") return;
    const racine = zone.current;
    let obs: IntersectionObserver | null = null;
    const demarrer = () => {
      if (obs || !hasAnalyticsConsent()) return;
      obs = new IntersectionObserver((entrees) => {
        if (!hasAnalyticsConsent()) return;
        for (const e of entrees) {
          if (!e.isIntersecting || e.intersectionRatio < 0.5) continue;
          const el = e.target as HTMLElement;
          const id = el.dataset.offrePub, rang = el.dataset.rang;
          const cle = `pub-soldes-vue-${config?.campagne}-${rang}`;
          try { if (sessionStorage.getItem(cle)) { obs?.unobserve(el); continue; } sessionStorage.setItem(cle, "1"); } catch { /* rien */ }
          if (id) trackEvent("deal_view", { dealId: id, metadata: { source: `vus_dans_notre_pub_${rang}`, campagne: config?.campagne } });
          obs?.unobserve(el);
        }
      }, { threshold: [0.5] });
      racine.querySelectorAll<HTMLElement>("[data-offre-pub]").forEach((el) => obs?.observe(el));
    };
    demarrer();
    window.addEventListener(CONSENT_EVENT, demarrer);
    return () => { obs?.disconnect(); window.removeEventListener(CONSENT_EVENT, demarrer); };
  }, [visible, lignes, config]);

  // Visiteurs de la publicité (liens de campagne) : on les amène directement à la rubrique, les offres de la vidéo à l'écran.
  const haut = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!visible || !config) return;
    let pub = false;
    try { pub = new URLSearchParams(window.location.search).get("utm_campaign") === config.campagne; } catch { /* rien */ }
    if (!pub || window.scrollY > 40) return;
    // Le titre de la rubrique juste sous l'en-tête, qu'il soit affiché ou replié : jamais caché derrière.
    const placer = () => {
      const titre = haut.current?.querySelector(".sd-pub-h2");
      if (!titre) return;
      const entete = document.querySelector("header");
      const bas = entete ? Math.max(0, entete.getBoundingClientRect().bottom) : 0;
      let ecart = titre.getBoundingClientRect().top - (bas + 10);
      // Petit écran (320×568) : la bannière cookies ne doit jamais cacher le bouton « Voir l'offre » de l'offre vedette.
      const banniere = document.querySelector('[aria-label="Consentement aux cookies"]');
      const voir = haut.current?.querySelector(".sd-pub-voir");
      if (banniere && voir) {
        const depasse = voir.getBoundingClientRect().bottom - ecart - (banniere.getBoundingClientRect().top - 8);
        if (depasse > 0) ecart += Math.min(depasse, titre.getBoundingClientRect().height + 40);
      }
      if (Math.abs(ecart) > 4) window.scrollTo(0, Math.max(0, window.scrollY + ecart));
    };
    const ids = [500, 1100, 1800, 2600].map((t) => window.setTimeout(placer, t));
    // Le visiteur commence à faire défiler, touche l'écran ou le clavier : on ne le replace plus jamais.
    const stop = () => { ids.forEach((i) => window.clearTimeout(i)); arret(); };
    const evts = ["wheel", "touchstart", "pointerdown", "keydown"] as const;
    const arret = () => evts.forEach((e) => window.removeEventListener(e, stop));
    evts.forEach((e) => window.addEventListener(e, stop, { passive: true }));
    return () => { ids.forEach((i) => window.clearTimeout(i)); arret(); };
  }, [visible, config]);

  // catalogue ou configuration encore en chargement : place réservée (la page ne saute pas quand la rubrique arrive)
  if (!config || !deals.length) return <div className="sd-pub-reserve" aria-hidden="true" />;
  if (!visible) return null;
  const [vedette, ...autres] = lignes;
  return (
    <section className="sd sd-pub scroll-mt-0" data-phase={etat.phase} aria-labelledby="sd-pub-titre" ref={haut}>
      <DefsSoldes />
      <div className="sd-rayons-cadre" aria-hidden="true"><div className="sd-rayons" /></div>
      <div className="sd-pub-tete">
        <p className="sd-pub-sur">Soldes d'hiver · jusqu'au {dateLongue(etat.fin, "fr")}</p>
        <p className="sd-pub-titre" id="sd-pub-titre"><span className="sd-pub-t1">C'est parti</span> <span className="sd-pub-t2">pour les</span> <span className="sd-pub-t3">soldes !</span></p>
      </div>
      <div className="sd-pub-rubrique" ref={zone}>
        <h2 className="sd-pub-h2"><span>{config?.titre || "Les offres vues dans notre pub"}</span></h2>
        <div className="sd-pub-grille">
          <CartePub ligne={vedette} rang={0} />
          <AutresOffres lignes={autres} />
        </div>
        <a className="sd-pub-tout" href="#toutes-les-soldes" onClick={(e) => {
          trackEvent("soldes_tout_voir", { metadata: { source: "vus_dans_notre_pub", campagne: config?.campagne } });
          const cible = document.getElementById("toutes-les-soldes");
          if (cible) { e.preventDefault(); cible.scrollIntoView({ behavior: "smooth", block: "start" }); }
        }}>Découvrir tous les soldes</a>
      </div>
      <div className="sd-pub-promesse">
        <img className="sd-pub-mannequin" src="/campagne/mannequin.webp" alt="" aria-hidden="true" width={640} height={1285} loading="lazy" decoding="async" />
        <p className="sd-pub-p1">Vos boutiques préférées.</p>
        <p className="sd-pub-p2">Une seule adresse.</p>
        <p className="sd-pub-texte">
          Goldeals Club déniche pour vous les meilleures offres mode, sneakers et accessoires auprès de ses boutiques partenaires.
          Vous choisissez votre offre et achetez directement sur le site de la boutique partenaire.
        </p>
        <ul className="sd-pub-assurances">
          {ASSURANCES.map((a) => <li key={a}><span aria-hidden="true">✓</span> {a}</li>)}
        </ul>
        <p className="sd-pub-boutiques">{deals.length.toLocaleString("fr-FR")} offres en ce moment dans {boutiques} boutiques partenaires</p>
      </div>
    </section>
  );
}
