/**
 * Vitrine interactive des soldes : onglets défilants, deux étagères par page, défilement
 * horizontal par glissement (téléphone) ou flèches. Chaque produit est une case autonome :
 * photo posée sur sa planche, tampon de remise, favori, fiche de prix et bouton vers l'offre.
 */
import { suivreOffresMoment } from "@/lib/offres-moment";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import LienOffre from "@/components/LienOffre";
import { ChevronLeft, ChevronRight, Heart } from "lucide-react";
import type { Deal } from "@/lib/data";
import type { EtatCampagne } from "@/lib/campagne";
import { useFavorites } from "@/lib/favorites";
import { ONGLETS_VITRINE, selectionVitrine, type OngletVitrine } from "@/lib/selection-soldes";
import { AncienPrix, LienBoutique, OutilsOffre, Prix, Tampon, eclatFond, imageProxy, nomBoutique, type TexteSoldes } from "./elements";
import { useMedia } from "./AfficheSoldes";

function CaseVitrine({ deal, t, onCasse, prioritaire, court, rang }: { deal: Deal; t: TexteSoldes; onCasse: (id: string) => void; prioritaire: boolean; court: boolean; rang: number }) {
  const { toggle, isFav } = useFavorites();
  const fav = isFav(deal.id);
  const [direct, setDirect] = useState(false);
  const [eclat, setEclat] = useState<number | null>(null);
  const remise = Math.round(deal.discount_percent ?? 0);
  const boutique = nomBoutique(deal.merchant);
  const titre = deal.title.replace(new RegExp(`^${deal.brand.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s+`, "i"), "");
  return (
    <article className="sd-case" data-offre={deal.id} aria-label={`${deal.brand} ${titre}`} style={{ ["--i" as string]: rang }}>
      <div className="sd-case-produit">
        <LienOffre offre={deal} emplacement="vitrine-soldes" zone="photo" className="sd-case-photo" ariaLabel={`${deal.brand} ${titre} : ${t.voirChez} ${boutique}`}>
          <img
            src={direct ? deal.image_url : imageProxy(deal.image_url, 420)}
            srcSet={direct ? undefined : `${imageProxy(deal.image_url, 280)} 280w, ${imageProxy(deal.image_url, 420)} 420w, ${imageProxy(deal.image_url, 640)} 640w`}
            sizes="(max-width: 767px) 45vw, 300px"
            alt={deal.title}
            crossOrigin={direct ? undefined : "anonymous"}
            style={eclat ? { filter: `brightness(${eclat})` } : undefined}
            loading={prioritaire ? "eager" : "lazy"}
            decoding="async"
            onError={() => (direct ? onCasse(deal.id) : setDirect(true))}
            onLoad={(e) => {
              const i = e.currentTarget;
              if (i.naturalWidth < 100 || i.naturalHeight < 100) { onCasse(deal.id); return; }
              if (!direct) setEclat(eclatFond(i));
            }}
          />
        </LienOffre>
        <span className="sd-contact" />
        <Tampon remise={remise} verifie={deal.verif === "partenaire"} />
        <button type="button" className="sd-favori" aria-pressed={fav} aria-label={fav ? t.retirerFavori : t.ajouterFavori} onClick={() => toggle(deal.id)}>
          <Heart width={18} height={18} strokeWidth={2} fill={fav ? "currentColor" : "none"} />
        </button>
        <OutilsOffre deal={deal} emplacement="vitrine-soldes" t={t} partageSeul className="sd-outils sd-outils--vitrine" />
      </div>
      <div className="sd-planche" aria-hidden="true" />
      <div className="sd-ticket">
        <span className="sd-chez">{t.chez} <b>{boutique}</b></span>
        <LienOffre offre={deal} emplacement="vitrine-soldes" zone="titre" className="sd-nom-court" tabIndex={-1}><b>{deal.brand}</b> {titre}</LienOffre>
        {/* le prix mène aussi à l'offre chez la boutique (02/01/2027) */}
        <LienOffre offre={deal} emplacement="vitrine-soldes" zone="prix" className="sd-prix-ligne sd-lien-prix" tabIndex={-1} ariaHidden>
          <Prix valeur={Number(deal.sale_price)} />
          {deal.original_price ? <AncienPrix valeur={Number(deal.original_price)} /> : null}
          <span className="sd-vh sd-remise">−{remise} %</span>
        </LienOffre>
      </div>
      <LienBoutique deal={deal} source="vitrine-soldes" className="sd-plaque sd-voir">{court ? t.voir : `${t.voirChez} ${boutique}`}</LienBoutique>
    </article>
  );
}

/** Onglets défilants : indice visuel des onglets cachés, onglet actif ramené dans la zone visible. */
function Filtres({ actif, onChange, t }: { actif: OngletVitrine; onChange: (o: OngletVitrine) => void; t: TexteSoldes }) {
  const piste = useRef<HTMLDivElement>(null);
  const [bords, setBords] = useState({ g: false, d: false });
  const maj = () => {
    const p = piste.current;
    if (!p) return;
    setBords({ g: p.scrollLeft > 4, d: p.scrollLeft + p.clientWidth < p.scrollWidth - 4 });
  };
  useEffect(() => {
    maj();
    const p = piste.current;
    if (!p) return;
    const ro = new ResizeObserver(maj);
    ro.observe(p);
    return () => ro.disconnect();
  }, []);
  useEffect(() => {
    const p = piste.current;
    const b = p?.querySelector<HTMLElement>(`[data-cle="${actif}"]`);
    if (!p || !b) return;
    const cible = b.offsetLeft - (p.clientWidth - b.offsetWidth) / 2;
    p.scrollTo({ left: Math.max(0, cible), behavior: "smooth" }); // sans faire défiler la page
  }, [actif]);
  const clavier = (e: React.KeyboardEvent) => {
    const i = ONGLETS_VITRINE.findIndex((o) => o.cle === actif);
    const n = e.key === "ArrowRight" ? i + 1 : e.key === "ArrowLeft" ? i - 1 : -9;
    if (n === -9) return;
    e.preventDefault();
    const o = ONGLETS_VITRINE[(n + ONGLETS_VITRINE.length) % ONGLETS_VITRINE.length];
    onChange(o.cle);
    piste.current?.querySelector<HTMLElement>(`[data-cle="${o.cle}"]`)?.focus();
  };
  return (
    <div className="sd-filtres" data-gauche={bords.g ? "1" : "0"} data-droite={bords.d ? "1" : "0"}>
      <div className="sd-filtres-piste" ref={piste} role="tablist" aria-label={t.vitrine} onScroll={maj} onKeyDown={clavier}>
        {ONGLETS_VITRINE.filter((o) => o.cle !== "remises").map((o) => (
          <button key={o.cle} data-cle={o.cle} type="button" role="tab" className="sd-filtre" aria-selected={o.cle === actif} tabIndex={o.cle === actif ? 0 : -1}
            aria-controls="sd-vitrine-pages" onClick={() => onChange(o.cle)}>{o.libelle}</button>
        ))}
      </div>
      <button type="button" className="sd-filtres-suite" hidden={!bords.d} aria-label={t.suivant} tabIndex={-1}
        onClick={() => piste.current?.scrollBy({ left: piste.current.clientWidth * 0.7, behavior: "smooth" })}>
        <ChevronRight width={18} height={18} strokeWidth={2.4} />
      </button>
    </div>
  );
}

export default function VitrineSoldes({ etat, deals, exclus, remiseMax, t, onSelection }: {
  etat: EtatCampagne; deals: Deal[]; exclus: Set<string>; remiseMax: number; t: TexteSoldes; onSelection?: (ids: string[]) => void;
}) {
  const [onglet, setOnglet] = useState<OngletVitrine>("selection");
  const [casses, setCasses] = useState<Set<string>>(new Set());
  const tel = useMedia("(max-width: 767px)");
  const tablette = useMedia("(min-width: 768px) and (max-width: 1100px)");
  const cols = tel ? 2 : tablette ? 3 : 4;
  const parPage = cols * 2;

  const liste = useMemo(() => {
    const ex = new Set([...exclus, ...casses]);
    return selectionVitrine(deals, onglet, ex, onglet === "selection" ? 8 : 12);
  }, [deals, onglet, exclus, casses]);

  useEffect(() => { if (onglet === "selection") onSelection?.(liste.map((d) => d.id)); }, [liste, onglet, onSelection]);

  const pages = useMemo(() => {
    const r: Deal[][] = [];
    for (let i = 0; i < liste.length; i += parPage) r.push(liste.slice(i, i + parPage));
    return r;
  }, [liste, parPage]);

  const piste = useRef<HTMLDivElement>(null);
  const [page, setPage] = useState(0);
  useEffect(() => { setPage(0); piste.current?.scrollTo({ left: 0 }); }, [onglet, parPage]);
  const allerA = (p: number) => {
    const el = piste.current;
    if (!el) return;
    el.scrollTo({ left: p * el.clientWidth, behavior: "smooth" });
  };
  const surDefilement = () => {
    const el = piste.current;
    if (el) setPage(Math.round(el.scrollLeft / Math.max(1, el.clientWidth)));
  };

  const casser = (id: string) => setCasses((s) => new Set(s).add(id));

  return (
    <section id="vitrine" className="sd-vitrine" aria-labelledby="sd-vitrine-titre">
      <div className="sd-vitrine-boite">
        <div className="sd-vitrine-tete">
          <div style={{ minWidth: 0 }}>
            <h2 id="sd-vitrine-titre">{etat.phase === "avant" ? t.vitrineAvant : t.vitrine}</h2>
            <p>{t.vitrineSous}</p>
          </div>
          <Filtres actif={onglet} onChange={setOnglet} t={t} />
        </div>
        <div className="sd-cadre">
          <div className="sd-vitre">
            <div className="sd-reflet" aria-hidden="true" />
            <div className="sd-vitre-tete">
              <p className="sd-lettrage" aria-hidden="true">Goldeals Club</p>
              <div className="sd-carton-suspendu">
                <small>{etat.phase === "avant" ? t.promosJusqua : t.jusqua}</small>
                <strong>−{remiseMax} %</strong>
              </div>
            </div>
            <div id="sd-vitrine-pages" className="sd-pages" ref={piste} onScroll={surDefilement} role="tabpanel" aria-roledescription="carrousel">
              {pages.map((l, i) => (
                <div key={`${onglet}-${i}`} className="sd-page" style={{ ["--cols" as string]: cols, ["--gx" as string]: tel ? "12px" : "22px" }} aria-label={`${t.page} ${i + 1} / ${pages.length}`} role="group">
                  {l.map((d, k) => <CaseVitrine key={d.id} deal={d} t={t} onCasse={casser} prioritaire={i === 0 && k < cols} court={tel} rang={k} />)}
                </div>
              ))}
            </div>
            <div className="sd-nav" hidden={pages.length < 2}>
              <button type="button" className="sd-fleche" onClick={() => allerA(page - 1)} disabled={page <= 0} aria-label={t.precedent}><ChevronLeft width={20} height={20} strokeWidth={2.4} /></button>
              <div className="sd-pastilles" aria-hidden="true">
                {pages.map((_, i) => <button key={i} type="button" tabIndex={-1} aria-current={i === page ? "true" : "false"} onClick={() => allerA(i)} />)}
              </div>
              <button type="button" className="sd-fleche" onClick={() => allerA(page + 1)} disabled={page >= pages.length - 1} aria-label={t.suivant}><ChevronRight width={20} height={20} strokeWidth={2.4} /></button>
            </div>
          </div>
        </div>
        <div className="sd-tout-voir">
          <Link to={etat.phase === "avant" ? "/category/all" : "/soldes"} onClick={etat.phase === "avant" ? () => suivreOffresMoment("vitrine_soldes") : undefined} className="sd-plaque sd-plaque--clair">{t.toutVoir}</Link>
        </div>
      </div>
    </section>
  );
}
