import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid } from "recharts";
import { RefreshCw, Lock, Check, X, ExternalLink, LogOut } from "lucide-react";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import SEOHead from "@/components/SEOHead";
import { kpiDefs, graphesDefs } from "@/lib/admin-kpi-definitions";
import { useAdminT } from "@/lib/admin-i18n";
import { Carte, Grille, Section, Indisponible, Graphe, Cadre, Infobulle, Evolution, ENCRE, AXE } from "@/components/admin-kpi/ui";
import PeriodSelector from "@/components/admin-kpi/PeriodSelector";
import DealsExplorer, { type DonneesDeals, type Params } from "@/components/admin-kpi/DealsExplorer";
import SocialSection, { type DonneesReseaux } from "@/components/admin-kpi/SocialSection";
import TrafficSection, { type DonneesTrafic } from "@/components/admin-kpi/TrafficSection";
import AlerteSoldesSection from "@/components/admin-kpi/AlerteSoldesSection";
import SanteAffiliationsSection from "@/components/admin-kpi/SanteAffiliationsSection";
import SanteImagesSection from "@/components/admin-kpi/SanteImagesSection";

/* ------------------------------------------------------------------ */
/* Types renvoyés par /api/admin-kpi                                   */
/* ------------------------------------------------------------------ */
type Totaux = {
  clics: number; ventes: number; ventesEnAttente: number; ventesValidees: number; ventesRefusees: number;
  ca: number; commissions: number; commissionsValidees: number; commissionsEnAttente: number;
};
type Donnees = {
  genere: string;
  cache?: boolean;
  awin:
    | { disponible: true; periode: { debut: string; fin: string }; courant: Totaux; precedent: Totaux; joursMaxDetail: number;
        parJour: { date: string; clics: number | null; ventes: number | null; commissions: number | null }[] | null;
        partenaires: { nom: string; clics: number; ventes: number; ca: number; commissions: number }[] }
    | { disponible: false; raison: string };
  videos:
    | { disponible: true; jours: { jour: string; publiees: number; prevues: number; themes: { theme: string; publiee: boolean }[] }[] }
    | { disponible: false; raison: string };
  catalogue: {
    disponible: boolean; raison?: string; maj?: string; offres?: number; partenaires?: number; marques?: number;
    remise_moyenne?: number; prix_median?: number; tranches_remise?: Record<string, number>;
    par_partenaire?: { nom: string; offres: number; remise_moyenne: number }[];
    categories?: Record<string, number>; top_marques?: { nom: string; offres: number }[];
    reseaux?: { facebook?: { url?: string; abonnes?: number }; instagram?: { url?: string; abonnes?: number; publications?: number } };
    fabrication?: { dernier: { date: string; resultat: string } | null };
  };
};

const CLE_MDP = "gdc-admin-mdp";
// Paramètres de l'explorateur conservés dans l'adresse (période, filtres, détail…).
const CLES = ["periode", "granularite", "portee", "marques", "marchands", "categories", "prixMin", "prixMax", "remiseMin", "detail", "detailValeur", "recherche", "tri", "page", "classementTri", "rs_reseau", "rs_theme", "rs_tri", "rs_page"];
// Un changement de ces paramètres ne remet pas la pagination à 1.
const SANS_RETOUR_PAGE = new Set(["page", "classementTri", "rs_page", "rs_tri", "rs_reseau", "rs_theme"]);

const CATEGORIES: Record<string, { fr: string; en: string }> = {
  sneakers: { fr: "Sneakers", en: "Sneakers" }, "t-shirts": { fr: "T-shirts", en: "T-shirts" }, pantalons: { fr: "Pantalons", en: "Trousers" },
  hoodies: { fr: "Hoodies & sweats", en: "Hoodies & sweats" }, vestes: { fr: "Vestes", en: "Jackets" }, accessoires: { fr: "Accessoires", en: "Accessories" }, autres: { fr: "Autres", en: "Other" },
};
const THEMES: Record<string, { fr: string; en: string }> = {
  sneakers: { fr: "Sneakers", en: "Sneakers" }, vetements: { fr: "Vêtements", en: "Clothing" }, accessoires: { fr: "Accessoires", en: "Accessories" }, enfants: { fr: "Enfants", en: "Kids" },
};

const AdminKpiPage = () => {
  const { t, lang, nb, eur, pct, jour, instant } = useAdminT();
  const K = kpiDefs(lang);
  const G = graphesDefs(lang);

  const [mdp, setMdp] = useState<string>(() => { try { return sessionStorage.getItem(CLE_MDP) || ""; } catch { return ""; } });
  const [saisie, setSaisie] = useState("");
  const [donnees, setDonnees] = useState<Donnees | null>(null);
  const [deals, setDeals] = useState<DonneesDeals | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [erreurDeals, setErreurDeals] = useState<string | null>(null);
  const [chargement, setChargement] = useState(false);
  const [chargementDeals, setChargementDeals] = useState(false);
  const [reseaux, setReseaux] = useState<DonneesReseaux | null>(null);
  const [erreurReseaux, setErreurReseaux] = useState<string | null>(null);
  const [chargementReseaux, setChargementReseaux] = useState(false);

  const [sp, setSp] = useSearchParams();
  const params: Params = useMemo(() => {
    const p: Params = {};
    for (const k of CLES) { const v = sp.get(k); if (v) p[k] = v; }
    p.periode ||= "j30";
    p.granularite ||= "auto";
    return p;
  }, [sp]);
  const setParams = useCallback((maj: Params, options?: { garderPage?: boolean }) => {
    setSp((prev) => {
      const n = new URLSearchParams(prev);
      for (const [k, v] of Object.entries(maj)) { if (v) n.set(k, v); else n.delete(k); }
      if (!options?.garderPage && !Object.keys(maj).every((k) => SANS_RETOUR_PAGE.has(k))) n.delete("page");
      // Pagination des publications : remise à 1 quand un filtre réseau / thème / tri / période change.
      if (!options?.garderPage && Object.keys(maj).some((k) => k !== "rs_page" && (k.startsWith("rs_") || k === "periode"))) n.delete("rs_page");
      return n;
    }, { replace: true });
  }, [setSp]);

  const deconnecter = useCallback(() => { setMdp(""); setDonnees(null); setDeals(null); try { sessionStorage.removeItem(CLE_MDP); } catch { /* */ } }, []);

  // Vue d'ensemble (Awin, audience, catalogue du jour, production).
  const charger = useCallback(async (motDePasse: string, forcer = false) => {
    setChargement(true); setErreur(null);
    try {
      const r = await fetch(`/api/admin-kpi?periode=${encodeURIComponent(params.periode)}${forcer ? "&refresh=1" : ""}`, { headers: { "x-admin-password": motDePasse } });
      const j = await r.json().catch(() => ({}));
      if (r.status === 401) { setErreur(t.mdpIncorrect); deconnecter(); return; }
      if (!r.ok) { setErreur(j.erreur || `Erreur ${r.status}`); return; }
      setDonnees(j); setMdp(motDePasse); try { sessionStorage.setItem(CLE_MDP, motDePasse); } catch { /* */ }
    } catch {
      setErreur(t.serveurInjoignable);
    } finally { setChargement(false); }
  }, [params.periode, t, deconnecter]);

  // Bons plans (historique des offres, clics, favoris) : la dernière requête gagne.
  const requete = useRef(0);
  const chargerDeals = useCallback(async (motDePasse: string, forcer = false) => {
    const n = ++requete.current;
    setChargementDeals(true); setErreurDeals(null);
    try {
      const q = new URLSearchParams(params);
      if (forcer) q.set("refresh", "1");
      const r = await fetch(`/api/admin-deals?${q}`, { headers: { "x-admin-password": motDePasse } });
      const j = await r.json().catch(() => ({}));
      if (n !== requete.current) return;
      if (r.status === 401) { deconnecter(); return; }
      if (!r.ok) { setErreurDeals(j.erreur || `Erreur ${r.status}`); return; }
      setDeals(j);
    } catch {
      if (n === requete.current) setErreurDeals(t.serveurInjoignable);
    } finally { if (n === requete.current) setChargementDeals(false); }
  }, [params, t, deconnecter]);

  // Réseaux sociaux : période + filtres propres (rs_*).
  const requeteRs = useRef(0);
  const paramsRs = useMemo(() => {
    const q = new URLSearchParams({ periode: params.periode, granularite: params.granularite });
    for (const k of ["rs_reseau", "rs_theme", "rs_tri", "rs_page"]) if (params[k]) q.set(k, params[k]);
    return q.toString();
  }, [params]);
  const chargerReseaux = useCallback(async (motDePasse: string, forcer = false) => {
    const n = ++requeteRs.current;
    setChargementReseaux(true); setErreurReseaux(null);
    try {
      const r = await fetch(`/api/admin-reseaux?${paramsRs}${forcer ? "&refresh=1" : ""}`, { headers: { "x-admin-password": motDePasse } });
      const j = await r.json().catch(() => ({}));
      if (n !== requeteRs.current) return;
      if (!r.ok) { setErreurReseaux(j.erreur || `Erreur ${r.status}`); return; }
      setReseaux(j);
    } catch {
      if (n === requeteRs.current) setErreurReseaux(t.serveurInjoignable);
    } finally { if (n === requeteRs.current) setChargementReseaux(false); }
  }, [paramsRs, t]);
  useEffect(() => { if (mdp && donnees) chargerReseaux(mdp); }, [mdp, !!donnees, paramsRs]); // eslint-disable-line react-hooks/exhaustive-deps

  // Trafic du site (visites, sources, clics) : même période que le reste.
  const [trafic, setTrafic] = useState<DonneesTrafic | null>(null);
  const [chargementTrafic, setChargementTrafic] = useState(false);
  const [erreurTrafic, setErreurTrafic] = useState<string | null>(null);
  const requeteTr = useRef(0);
  const chargerTrafic = useCallback(async (motDePasse: string, forcer = false) => {
    const n = ++requeteTr.current;
    setChargementTrafic(true); setErreurTrafic(null);
    try {
      const q = new URLSearchParams({ periode: params.periode, granularite: params.granularite });
      if (forcer) q.set("refresh", "1");
      const r = await fetch(`/api/admin-trafic?${q}`, { headers: { "x-admin-password": motDePasse } });
      const j = await r.json().catch(() => ({}));
      if (n !== requeteTr.current) return;
      if (!r.ok) { setErreurTrafic(j.erreur || `Erreur ${r.status}`); return; }
      setTrafic(j);
    } catch {
      if (n === requeteTr.current) setErreurTrafic(t.serveurInjoignable);
    } finally { if (n === requeteTr.current) setChargementTrafic(false); }
  }, [params.periode, params.granularite, t]);
  useEffect(() => { if (mdp && donnees) chargerTrafic(mdp); }, [mdp, !!donnees, params.periode, params.granularite]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { if (mdp) charger(mdp); }, [mdp, params.periode]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (mdp && donnees) chargerDeals(mdp); }, [mdp, !!donnees, params]); // eslint-disable-line react-hooks/exhaustive-deps

  const awin = donnees?.awin;
  const cat = donnees?.catalogue;
  const videos = donnees?.videos;

  const calc = useMemo(() => {
    if (!awin || !awin.disponible) return null;
    const c = awin.courant, p = awin.precedent;
    const conv = c.clics ? (c.ventes / c.clics) * 100 : null;
    const convP = p.clics ? (p.ventes / p.clics) * 100 : null;
    const epc = c.clics ? c.commissions / c.clics : null;
    const epcP = p.clics ? p.commissions / p.clics : null;
    const panier = c.ventes ? c.ca / c.ventes : null;
    const panierP = p.ventes ? p.ca / p.ventes : null;
    return { c, p, conv, convP, epc, epcP, panier, panierP };
  }, [awin]);

  /* ---------- Connexion ---------- */
  if (!donnees) {
    return (
      <div className="min-h-screen bg-background flex flex-col">
        <SEOHead title={`${t.titre} — GOLDEALS CLUB`} description={t.acces} canonical="https://www.goldealsclub.com/admin" />
        <Header />
        <main className="flex-1 container mx-auto px-4 py-20 max-w-sm">
          <Lock className="w-5 h-5 text-foreground/30 mb-4" strokeWidth={1.5} />
          <h1 className="font-display text-2xl tracking-wider mb-2">{t.titre}</h1>
          <p className="font-body text-xs text-foreground/50 mb-8">{t.acces}</p>
          <form onSubmit={(e) => { e.preventDefault(); if (saisie) charger(saisie); }} className="space-y-3">
            <label className="block font-display text-[10px] uppercase tracking-widest text-foreground/50" htmlFor="mdp">{t.motDePasse}</label>
            <input id="mdp" type="password" autoComplete="current-password" value={saisie} onChange={(e) => setSaisie(e.target.value)}
              className="w-full border border-foreground/20 bg-transparent px-3 py-2.5 text-sm focus:outline-none focus:border-foreground/50" />
            <button type="submit" disabled={chargement || !saisie}
              className="w-full bg-foreground text-background py-2.5 text-[11px] font-display uppercase tracking-widest disabled:opacity-40">
              {chargement ? t.chargement : t.entrer}
            </button>
            {erreur && <p className="text-xs text-red-700 dark:text-red-400">{erreur}</p>}
          </form>
        </main>
        <Footer />
      </div>
    );
  }

  /* ---------- Tableau de bord ---------- */
  const offresMax = Math.max(1, ...(cat?.par_partenaire || []).map((p) => p.offres));
  const tranches = cat?.tranches_remise
    ? ["moins de 20 %", "20-29 %", "30-49 %", "50 % et +"].map((k) => ({ tranche: lang === "en" ? k.replace("moins de", "under").replace("et +", "+") : k, offres: cat.tranches_remise![k] || 0 }))
    : [];
  const categories = Object.entries(cat?.categories || {}).map(([k, v]) => ({ cat: CATEGORIES[k]?.[lang] || k, offres: v }));
  const offres50 = cat?.tranches_remise?.["50 % et +"];
  const vids = videos && videos.disponible ? videos.jours : [];
  const vidsPubliees = vids.reduce((s, j) => s + j.publiees, 0);
  const vidsPrevues = vids.reduce((s, j) => s + j.prevues, 0);
  const fab = cat?.fabrication?.dernier;
  const tout = (forcer = true) => { charger(mdp, forcer); chargerDeals(mdp, forcer); chargerReseaux(mdp, forcer); chargerTrafic(mdp, forcer); };

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <SEOHead title={`${t.titre} — GOLDEALS CLUB`} description={t.acces} canonical="https://www.goldealsclub.com/admin" />
      <Header />
      <main className="flex-1 container mx-auto px-4 py-10 md:py-14 max-w-6xl">
        {/* En-tête */}
        <div className="flex flex-wrap items-end justify-between gap-4 mb-8">
          <div>
            <p className="text-[10px] font-display uppercase tracking-[0.25em] text-foreground/40 mb-2">{t.admin}</p>
            <h1 className="font-display text-3xl md:text-4xl tracking-wider">{t.titre}</h1>
            <p className="font-body text-xs text-foreground/50 mt-2 max-w-xl">{t.aJour} {instant(donnees.genere)}. {t.aideInfo}</p>
          </div>
          <div className="flex gap-2">
            <button onClick={() => tout()} disabled={chargement || chargementDeals || chargementReseaux}
              className="inline-flex items-center gap-2 border border-foreground/20 px-3 py-2 text-[10px] font-display uppercase tracking-widest hover:border-foreground/50 disabled:opacity-40">
              <RefreshCw className={`w-3.5 h-3.5 ${chargement || chargementDeals || chargementReseaux ? "animate-spin" : ""}`} /> {t.actualiser}
            </button>
            <button onClick={deconnecter} className="inline-flex items-center gap-2 border border-foreground/20 px-3 py-2 text-[10px] font-display uppercase tracking-widest hover:border-foreground/50">
              <LogOut className="w-3.5 h-3.5" /> {t.quitter}
            </button>
          </div>
        </div>

        {/* Période (s'applique aux bons plans et aux revenus Awin) */}
        <div className="mb-12">
          <PeriodSelector periode={params.periode} granularite={params.granularite}
            onPeriode={(periode) => setParams({ periode, detail: "", detailValeur: "" })}
            onGranularite={(granularite) => setParams({ granularite }, { garderPage: true })}
            resolu={deals?.periode} historique={deals?.historique} />
        </div>

        {/* Protection des revenus : chaque offre publiée a-t-elle un lien affilié valide ? (02/01/2027) */}
        <Section id="sante-affiliations" titre="Santé des affiliations" intro="Chaque matin, en quelques secondes : les offres proposées aux visiteurs ont-elles toutes un lien d'affiliation Goldeals Club valide ? Contrôle quotidien avant publication + vérification en direct des offres en ligne.">
          <SanteAffiliationsSection motDePasse={mdp} />
        </Section>

        {/* Images des offres : contrôle offre par offre chaque nuit (02/01/2027) */}
        <Section id="sante-images" titre="Santé des images" intro="Chaque nuit, avant publication : chaque image d'offre est contrôlée (avec cache). Une image réparable est remplacée ; une offre dont l'image est introuvable est retirée jusqu'à ce que son image refonctionne.">
          <SanteImagesSection />
        </Section>

        {/* Campagne des soldes : suivi de l'alerte (jusqu'à la fin des envois, le 7 janvier 2027) */}
        {Date.now() < Date.parse("2027-01-08T00:00:00Z") && (
          <Section id="alerte-soldes" titre="Alerte soldes" intro="Inscrits, e-mails du 6 janvier, échecs et catalogue des soldes. La simulation calcule tout sans rien envoyer.">
            <AlerteSoldesSection motDePasse={mdp} />
          </Section>
        )}

        {/* 1. Trafic du site */}
        <Section id="trafic" titre={lang === "en" ? "Site traffic" : "Trafic du site"}
          intro={lang === "en" ? "Visits, traffic sources, pages viewed and clicks sent to merchants — the site's audience at a glance." : "Visites, sources de trafic, pages consultées et clics envoyés aux marchands : l'audience du site en un coup d'œil."}>
          <TrafficSection donnees={trafic} chargement={chargementTrafic} erreur={erreurTrafic} />
        </Section>

        {/* 2. Bons plans */}
        <Section id="bons-plans" titre={t.s_deals} intro={t.s_dealsIntro}>
          <DealsExplorer donnees={deals} params={params} setParams={setParams} chargement={chargementDeals} erreur={erreurDeals} />
        </Section>

        {/* 2. Revenus */}
        <Section titre={t.s_revenus} intro={t.s_revenusIntro}>
          {!awin || !awin.disponible || !calc ? (
            <Indisponible raison={(awin && "raison" in awin && awin.raison) || t.awinIndispo} />
          ) : (
            <div className={chargement ? "opacity-60 transition-opacity" : "transition-opacity"}>
              <Grille>
                <Carte def={K.commissions} valeur={eur(calc.c.commissions)} sous={t.dontEnAttente(eur(calc.c.commissionsEnAttente))} evolution={<Evolution actuel={calc.c.commissions} precedent={calc.p.commissions} />} />
                <Carte def={K.commissionsValidees} valeur={eur(calc.c.commissionsValidees)} sous={t.ventesValidees(nb(calc.c.ventesValidees), nb(calc.c.ventesRefusees))} evolution={<Evolution actuel={calc.c.commissionsValidees} precedent={calc.p.commissionsValidees} />} />
                <Carte def={K.ventes} valeur={nb(calc.c.ventes)} sous={t.enAttenteValidation(nb(calc.c.ventesEnAttente))} evolution={<Evolution actuel={calc.c.ventes} precedent={calc.p.ventes} />} />
                <Carte def={K.clics} valeur={nb(calc.c.clics)} evolution={<Evolution actuel={calc.c.clics} precedent={calc.p.clics} />} />
                <Carte def={K.conversion} valeur={pct(calc.conv, 2)} evolution={calc.conv != null ? <Evolution actuel={calc.conv} precedent={calc.convP} comparable={calc.convP != null} points /> : undefined}
                  alerte={calc.conv != null && calc.c.clics >= 200 && calc.conv < 1 ? t.sousRepere : undefined} />
                <Carte def={K.epc} valeur={calc.epc != null ? eur(calc.epc, 3) : "—"} evolution={calc.epc != null ? <Evolution actuel={calc.epc} precedent={calc.epcP} comparable={calc.epcP != null} /> : undefined} />
                <Carte def={K.panier} valeur={eur(calc.panier)} evolution={calc.panier != null ? <Evolution actuel={calc.panier} precedent={calc.panierP} comparable={calc.panierP != null} /> : undefined} />
                <div className="bg-background p-5 hidden lg:block" aria-hidden />
              </Grille>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mt-6">
                {awin.parJour ? (
                  <Graphe titre={G.clicsParJour.titre} description={G.clicsParJour.description}>
                    <BarChart data={awin.parJour.map((d) => ({ ...d, jour: jour(d.date), etiquetteLongue: jour(d.date, true) }))} margin={{ top: 4, right: 4, left: -18, bottom: 0 }} barCategoryGap={4}>
                      <CartesianGrid vertical={false} stroke="hsl(var(--foreground) / 0.08)" />
                      <XAxis dataKey="jour" tick={AXE} tickLine={false} axisLine={false} minTickGap={8} />
                      <YAxis tick={AXE} tickLine={false} axisLine={false} allowDecimals={false} />
                      <Tooltip cursor={{ fill: "hsl(var(--foreground) / 0.05)" }}
                        content={<Infobulle lignes={(p: { clics: number; ventes: number; commissions: number }) => [[t.clicsTooltip, nb(p.clics)], [t.th_ventes, nb(p.ventes)], [t.th_commissions, eur(p.commissions)]]} />} />
                      <Bar dataKey="clics" fill={ENCRE} radius={[4, 4, 0, 0]} fillOpacity={0.85} />
                    </BarChart>
                  </Graphe>
                ) : (
                  <Cadre titre={G.clicsParJour.titre} description={G.clicsParJour.description}>
                    <p className="text-xs text-foreground/55">{t.awinJoursMax(awin.joursMaxDetail)}</p>
                  </Cadre>
                )}

                <Cadre titre={G.partenairesAwin.titre} description={G.partenairesAwin.description}>
                  {awin.partenaires.length === 0 ? (
                    <p className="text-xs text-foreground/50">{t.aucunClicPeriode}</p>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-[11px] tabular-nums">
                        <thead>
                          <tr className="text-left font-display uppercase tracking-wider text-[9px] text-foreground/45 border-b border-foreground/10">
                            <th className="py-2 pr-2 font-normal">{t.th_partenaire}</th>
                            <th className="py-2 px-2 font-normal text-right">{t.clicsTooltip}</th>
                            <th className="py-2 px-2 font-normal text-right">{t.th_ventes}</th>
                            <th className="py-2 px-2 font-normal text-right">{t.th_ca}</th>
                            <th className="py-2 px-2 font-normal text-right">{t.th_commissions}</th>
                            <th className="py-2 pl-2 font-normal text-right">{t.th_epc}</th>
                          </tr>
                        </thead>
                        <tbody>
                          {awin.partenaires.map((p) => (
                            <tr key={p.nom} className="border-b border-foreground/5">
                              <td className="py-2 pr-2">{p.nom}</td>
                              <td className="py-2 px-2 text-right">{nb(p.clics)}</td>
                              <td className="py-2 px-2 text-right">{nb(p.ventes)}</td>
                              <td className="py-2 px-2 text-right">{eur(p.ca, 0)}</td>
                              <td className="py-2 px-2 text-right font-medium">{eur(p.commissions)}</td>
                              <td className="py-2 pl-2 text-right text-foreground/60">{p.clics ? eur(p.commissions / p.clics, 3) : "—"}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </Cadre>
              </div>
            </div>
          )}
        </Section>

        {/* 3. Réseaux sociaux */}
        <Section id="reseaux" titre={lang === "en" ? "Social media" : "Réseaux sociaux"}
          intro={lang === "en" ? "Followers, views and interactions of the daily videos on the 5 networks, and a check of each day's posts." : "Abonnés, vues et interactions des vidéos quotidiennes sur les 5 réseaux, et contrôle des publications de chaque jour."}>
          <SocialSection donnees={reseaux} params={params} setParams={setParams} chargement={chargementReseaux} erreur={erreurReseaux} />
          <p className="text-[11px] text-foreground/50 mt-4 flex flex-wrap items-center gap-x-2">
            <span>{K.visites.titre} : {K.visites.lecture}</span>
            <a href="https://vercel.com/goldealsclub-3631/goldealsclub/analytics" target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 underline">{t.ouvrirStats} <ExternalLink className="w-3 h-3" /></a>
          </p>
        </Section>

        {/* 4. Catalogue du jour */}
        <Section titre={t.s_catalogue} intro={<>{t.s_catalogueIntro}{cat?.maj ? ` — ${t.derniereMaj} ${instant(cat.maj)}` : ""}. <em>{t.aujourdhuiSeulement}</em></>}>
          {!cat?.disponible ? <Indisponible raison={cat?.raison || "—"} /> : (
            <>
              <Grille>
                <Carte def={K.offres} valeur={nb(cat.offres)} sous={offres50 != null ? t.dont50(nb(offres50)) : undefined} />
                <Carte def={K.partenaires} valeur={nb(cat.partenaires)} />
                <Carte def={K.remise} valeur={cat.remise_moyenne != null ? `−${cat.remise_moyenne} %` : "—"} />
                <Carte def={K.prixMedian} valeur={eur(cat.prix_median)} sous={cat.marques ? t.marquesCatalogue(nb(cat.marques)) : undefined} />
              </Grille>

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mt-6">
                <Cadre titre={G.offresParPartenaire.titre} description={G.offresParPartenaire.description}>
                  <ul className="space-y-2.5">
                    {(cat.par_partenaire || []).map((p) => (
                      <li key={p.nom} className="text-[11px]">
                        <div className="flex justify-between gap-2 mb-1">
                          <span>{p.nom}</span>
                          <span className="tabular-nums text-foreground/60">{nb(p.offres)} · −{p.remise_moyenne} %</span>
                        </div>
                        <div className="h-1.5 bg-foreground/8 rounded-full overflow-hidden">
                          <div className="h-full bg-foreground rounded-full" style={{ width: `${(p.offres / offresMax) * 100}%` }} />
                        </div>
                      </li>
                    ))}
                  </ul>
                </Cadre>
                <Graphe titre={G.tranchesRemise.titre} description={G.tranchesRemise.description} hauteur={260}>
                  <BarChart data={tranches} margin={{ top: 4, right: 4, left: -14, bottom: 0 }} barCategoryGap={10}>
                    <CartesianGrid vertical={false} stroke="hsl(var(--foreground) / 0.08)" />
                    <XAxis dataKey="tranche" tick={AXE} tickLine={false} axisLine={false} />
                    <YAxis tick={AXE} tickLine={false} axisLine={false} allowDecimals={false} />
                    <Tooltip cursor={{ fill: "hsl(var(--foreground) / 0.05)" }} content={<Infobulle lignes={(p: { offres: number }) => [[t.offresTooltip, nb(p.offres)]]} />} />
                    <Bar dataKey="offres" fill={ENCRE} radius={[4, 4, 0, 0]} fillOpacity={0.85} />
                  </BarChart>
                </Graphe>
                <Graphe titre={G.categories.titre} description={G.categories.description} hauteur={260}>
                  <BarChart data={categories} layout="vertical" margin={{ top: 0, right: 8, left: 8, bottom: 0 }} barCategoryGap={4}>
                    <XAxis type="number" tick={AXE} tickLine={false} axisLine={false} allowDecimals={false} />
                    <YAxis type="category" dataKey="cat" tick={AXE} tickLine={false} axisLine={false} width={96} />
                    <Tooltip cursor={{ fill: "hsl(var(--foreground) / 0.05)" }} content={<Infobulle lignes={(p: { offres: number }) => [[t.offresTooltip, nb(p.offres)]]} />} />
                    <Bar dataKey="offres" fill={ENCRE} radius={[0, 4, 4, 0]} fillOpacity={0.85} />
                  </BarChart>
                </Graphe>
              </div>
            </>
          )}
        </Section>

        {/* 5. Production */}
        <Section titre={t.s_production} intro={t.s_productionIntro}>
          <Grille cols={3}>
            <Carte def={K.videos} valeur={vidsPrevues ? `${vidsPubliees} / ${vidsPrevues}` : "—"}
              alerte={vidsPrevues && vidsPubliees < vidsPrevues ? t.nonPubliees(vidsPrevues - vidsPubliees) : undefined} />
            <Carte def={K.fabrication} valeur={fab ? (fab.resultat === "success" ? t.reussi : t.echec) : "—"} sous={fab ? instant(fab.date) : undefined}
              alerte={fab && fab.resultat !== "success" ? t.gardePrecedent : undefined} />
            <div className="bg-background p-5">
              <h3 className="font-display text-[10px] uppercase tracking-[0.18em] text-foreground/50">{t.pagesUtiles}</h3>
              <ul className="mt-3 space-y-2 text-[11px]">
                <li><Link to="/media-kit" className="underline hover:text-foreground/70">{t.mediaKit}</Link></li>
                <li><a href="https://ui.awin.com/awin/affiliate/2806680" target="_blank" rel="noopener noreferrer" className="underline hover:text-foreground/70">{t.compteAwin}</a></li>
                <li><a href="https://github.com/goldealsclub/goldealsclub/actions" target="_blank" rel="noopener noreferrer" className="underline hover:text-foreground/70">{t.taches}</a></li>
              </ul>
            </div>
          </Grille>

          {videos && "raison" in videos ? <div className="mt-6"><Indisponible raison={videos.raison} /></div> : vids.length > 0 && (
            <div className="mt-6">
              <Cadre titre={G.videosGrille.titre} description={G.videosGrille.description}>
                <div className="overflow-x-auto">
                  <table className="text-[11px]">
                    <thead>
                      <tr className="font-display uppercase tracking-wider text-[9px] text-foreground/45">
                        <th className="text-left font-normal pr-4 pb-2">{t.theme}</th>
                        {vids.map((j) => <th key={j.jour} className="font-normal px-2 pb-2 whitespace-nowrap">{jour(j.jour)}</th>)}
                      </tr>
                    </thead>
                    <tbody>
                      {["sneakers", "vetements", "accessoires", "enfants"].map((th) => (
                        <tr key={th}>
                          <td className="pr-4 py-1.5 text-foreground/70">{THEMES[th][lang]}</td>
                          {vids.map((j) => {
                            const v = j.themes.find((x) => x.theme === th);
                            return (
                              <td key={j.jour} className="px-2 py-1.5 text-center">
                                {!v ? <span className="text-foreground/25">·</span> : v.publiee
                                  ? <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-emerald-600/10 text-emerald-700 dark:text-emerald-400" title={t.publiee}><Check className="w-3 h-3" strokeWidth={2.5} /><span className="sr-only">{t.publiee}</span></span>
                                  : <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-red-600/10 text-red-700 dark:text-red-400" title={t.nonPubliee}><X className="w-3 h-3" strokeWidth={2.5} /><span className="sr-only">{t.nonPubliee}</span></span>}
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Cadre>
            </div>
          )}
        </Section>

        <p className="font-body text-[11px] text-foreground/35">
          {t.ancien} <Link to="/admin/ancien" className="underline">{t.ancienneVersion}</Link>.
        </p>
      </main>
      <Footer />
    </div>
  );
};

export default AdminKpiPage;
