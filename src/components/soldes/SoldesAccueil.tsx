/**
 * Zone de campagne de l'accueil : bannière, store, vitrine et bandeau de sortie, sur une seule
 * texture de papier. Affichée seulement pendant la campagne (voir src/lib/campagne.ts) ;
 * le reste du temps, l'accueil habituel revient tout seul.
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import "./soldes.css";
import { useGender } from "@/lib/gender-context";
import { useI18n } from "@/lib/i18n";
import { useCampagne, type EtatCampagne } from "@/lib/campagne";
import { remiseCoherente, selectionBanniere, selectionVitrine, useDetours, type ArticleBanniere } from "@/lib/selection-soldes";
import AfficheSoldes, { useAlerteOuverte } from "./AfficheSoldes";
import VitrineSoldes from "./VitrineSoldes";
import { DefsSoldes, dateLongue, imageProxy, textesSoldes } from "./elements";
import Devanture, { useAnimationOuverture } from "./Devanture";
import { useCatalogueSoldes } from "@/lib/catalogue-soldes";
import { suivreOffresMoment } from "@/lib/offres-moment";
import { allerVers } from "@/lib/defilement";

export default function SoldesAccueil({ etat, onExclus }: { etat: EtatCampagne; onExclus: (ids: Set<string>) => void }) {
  const { allDeals, filteredDeals, loading: chargement } = useGender();
  const { lang } = useI18n();
  const t = textesSoldes(lang);
  const detours = useDetours();

  const articles = useMemo<ArticleBanniere[]>(() => {
    const l = selectionBanniere(allDeals, detours);
    if (l.length >= 2 || !allDeals.length) return l;
    // Repli (sélection détourée indisponible) : les meilleures sneakers du jour, photos d'origine.
    return selectionVitrine(allDeals, "sneakers", new Set(), 4).map((deal) => ({
      deal,
      detour: { id: deal.id, image: imageProxy(deal.image_url, 700), ratio: 0.8, attache: { x: 0.62, y: 0.12 }, talon: "droite" as const, categorie: "sneakers", prixVerifie: deal.verif === "partenaire", brut: true },
    }));
  }, [allDeals, detours]);

  const remiseMax = useMemo(() => allDeals.reduce((m, d) => (remiseCoherente(d) ? Math.max(m, Math.floor(d.discount_percent ?? 0)) : m), 0), [allDeals]);
  const exclusBanniere = useMemo(() => new Set(articles.map((a) => a.deal.id)), [articles]);
  const [idsVitrine, setIdsVitrine] = useState<string[]>([]);
  const surSelection = useCallback((ids: string[]) => setIdsVitrine((p) => (p.join() === ids.join() ? p : ids)), []);
  useEffect(() => { onExclus(new Set([...exclusBanniere, ...idsVitrine])); }, [exclusBanniere, idsVitrine, onExclus]);

  // Avant le 6 janvier 8 h : la boutique est fermée (aucun produit, aucun prix). À 8 h : ouverture animée.
  const [ouverture, finOuverture] = useAnimationOuverture(etat);
  // Le 6 janvier dès 8 h : pas d'offres soldées tant que le catalogue d'après l'ouverture n'est pas prêt.
  const etatCatalogue = useCatalogueSoldes(etat.phase !== "avant", chargement);
  const attente = etatCatalogue === "attente" || etatCatalogue === "retard" ? etatCatalogue : undefined;
  const fermee = etat.phase === "avant" || !!attente || etatCatalogue === "verification";
  useEffect(() => { if (fermee) onExclus(new Set()); }, [fermee, onExclus]);
  if (etat.phase === "avant" || ouverture || attente) {
    return <Devanture etat={etat} variante="accueil" ouverture={ouverture} onOuvert={finOuverture} attente={attente} />;
  }
  // Vérification (quelques dixièmes de seconde) : place réservée, aucun prix.
  if (etatCatalogue === "verification") return <div className="sd" style={{ minHeight: "70vh" }} aria-busy="true" />;

  return (
    <div className="sd" data-phase={etat.phase}>
      <DefsSoldes />
      <AfficheSoldes etat={etat} articles={articles} deals={allDeals} lang={lang} t={t} />
      <div className="sd-store" aria-hidden="true" />
      <VitrineSoldes etat={etat} deals={filteredDeals} exclus={exclusBanniere} remiseMax={remiseMax} t={t} onSelection={surSelection} />
      <p className="sd-bandeau">{t.devise}</p>
    </div>
  );
}

/** Barre d'annonce de l'en-tête, selon la phase de la campagne. */
export function BarreAnnonceSoldes() {
  const etat = useCampagne();
  const { lang } = useI18n();
  const lieu = useLocation();
  const aller = useNavigate();
  const alerte = useAlerteOuverte();
  if (!etat) return null;
  const t = textesSoldes(lang);
  const date = etat.phase === "avant" ? dateLongue(etat.debut, lang) : dateLongue(etat.fin, lang);
  const texte = (etat.phase === "avant" ? t.annonceAvant : etat.phase === "pendant" ? t.annoncePendant : t.annonceFin).replace("{date}", date);
  return (
    <div className="sd-annonce" role="note">
      <span>✦ {texte}</span>
      {etat.phase === "avant" && alerte
        ? <a href="/#alerte-soldes" onClick={(e) => {
            e.preventDefault();
            const f = document.getElementById("alerte-soldes");
            if (f) allerVers(f, window.matchMedia("(prefers-reduced-motion: reduce)").matches);
            else aller("/#alerte-soldes");
          }}>{t.alerte}</a>
        : etat.phase === "avant"
          // service d'alerte indisponible ou en cours de chargement : le catalogue complet, comme « Voir les offres du moment »
          ? <Link to="/category/all" onClick={() => suivreOffresMoment("barre_annonce")}>{t.voirPromos}</Link>
          : <Link to="/soldes">{t.voirSoldes}</Link>}
    </div>
  );
}
