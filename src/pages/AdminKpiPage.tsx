import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from "recharts";
import {
  Info, ChevronDown, RefreshCw, Lock, ArrowUpRight, ArrowDownRight, Minus, Check, X, ExternalLink, AlertTriangle, LogOut,
} from "lucide-react";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import SEOHead from "@/components/SEOHead";
import { KPI, GRAPHES, type KpiDef } from "@/lib/admin-kpi-definitions";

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
    | { disponible: true; periode: { debut: string; fin: string }; courant: Totaux; precedent: Totaux;
        parJour: { date: string; clics: number | null; ventes: number | null; commissions: number | null }[];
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

/* ------------------------------------------------------------------ */
/* Formats                                                             */
/* ------------------------------------------------------------------ */
const nb = (n?: number | null) => (typeof n === "number" ? n.toLocaleString("fr-FR") : "—");
const eur = (n?: number | null, dec = 2) =>
  typeof n === "number" ? n.toLocaleString("fr-FR", { minimumFractionDigits: dec, maximumFractionDigits: dec }) + " €" : "—";
const pct = (n?: number | null, dec = 1) => (typeof n === "number" && isFinite(n) ? n.toLocaleString("fr-FR", { maximumFractionDigits: dec }) + " %" : "—");
const dateFr = (iso?: string, heure = false) =>
  iso ? new Date(iso).toLocaleString("fr-FR", { day: "numeric", month: "short", ...(heure ? { hour: "2-digit", minute: "2-digit" } : {}), timeZone: "Europe/Paris" }) : "—";
const jourCourt = (iso: string) => new Date(iso + "T12:00:00Z").toLocaleDateString("fr-FR", { day: "numeric", month: "short" });

const CATEGORIES_FR: Record<string, string> = {
  sneakers: "Sneakers", "t-shirts": "T-shirts", pantalons: "Pantalons", hoodies: "Hoodies & sweats",
  vestes: "Vestes", accessoires: "Accessoires", autres: "Autres",
};
const THEMES_FR: Record<string, string> = { sneakers: "Sneakers", vetements: "Vêtements", accessoires: "Accessoires", enfants: "Enfants" };

/* ------------------------------------------------------------------ */
/* Briques d'interface                                                 */
/* ------------------------------------------------------------------ */
const Evolution = ({ actuel, precedent, inverse = false }: { actuel?: number; precedent?: number; inverse?: boolean }) => {
  if (typeof actuel !== "number" || typeof precedent !== "number") return null;
  if (precedent === 0 && actuel === 0) return <span className="text-[11px] text-foreground/40 inline-flex items-center gap-1"><Minus className="w-3 h-3" /> stable</span>;
  if (precedent === 0) return <span className="text-[11px] text-foreground/50">nouveau</span>;
  const v = ((actuel - precedent) / precedent) * 100;
  const hausse = v > 0.5, baisse = v < -0.5;
  const bon = inverse ? baisse : hausse;
  const Icone = hausse ? ArrowUpRight : baisse ? ArrowDownRight : Minus;
  return (
    <span className={`text-[11px] inline-flex items-center gap-0.5 ${hausse || baisse ? (bon ? "text-emerald-700 dark:text-emerald-400" : "text-red-700 dark:text-red-400") : "text-foreground/40"}`}>
      <Icone className="w-3 h-3" strokeWidth={2} />
      {v > 0 ? "+" : ""}{v.toLocaleString("fr-FR", { maximumFractionDigits: 0 })} % <span className="text-foreground/40 ml-1">vs 30 j précédents</span>
    </span>
  );
};

const Detail = ({ def }: { def: KpiDef }) => (
  <dl className="mt-3 pt-3 border-t border-foreground/8 space-y-2 text-[11px] leading-relaxed">
    {[
      ["Calcul", def.calcul],
      ["Source", def.source],
      ["Mise à jour", def.frequence],
      ["Comment le lire", def.lecture],
    ].map(([k, v]) => (
      <div key={k}>
        <dt className="font-display uppercase tracking-wider text-[9px] text-foreground/40">{k}</dt>
        <dd className="font-body text-foreground/65">{v}</dd>
      </div>
    ))}
  </dl>
);

const Carte = ({ id, valeur, sous, evolution, alerte }: { id: keyof typeof KPI; valeur: string; sous?: React.ReactNode; evolution?: React.ReactNode; alerte?: string }) => {
  const def = KPI[id];
  const [ouvert, setOuvert] = useState(false);
  return (
    <div className="bg-background p-5 flex flex-col">
      <div className="flex items-start justify-between gap-2">
        <h3 className="font-display text-[10px] uppercase tracking-[0.18em] text-foreground/50">{def.titre}</h3>
        <button
          onClick={() => setOuvert((o) => !o)}
          className="text-foreground/30 hover:text-foreground/70 transition-colors -m-1 p-1"
          aria-expanded={ouvert}
          aria-label={`Détail de l'indicateur ${def.titre}`}
        >
          <Info className="w-3.5 h-3.5" strokeWidth={1.75} />
        </button>
      </div>
      <div className="font-display text-2xl md:text-[28px] tracking-wide mt-2 tabular-nums">{valeur}</div>
      {sous && <div className="text-[11px] text-foreground/55 mt-0.5">{sous}</div>}
      {evolution && <div className="mt-1">{evolution}</div>}
      {alerte && (
        <div className="mt-2 text-[11px] text-amber-800 dark:text-amber-300 inline-flex items-start gap-1">
          <AlertTriangle className="w-3 h-3 mt-0.5 shrink-0" /> {alerte}
        </div>
      )}
      <p className="font-body text-[11px] text-foreground/45 leading-relaxed mt-2">{def.resume}</p>
      <button onClick={() => setOuvert((o) => !o)} className="mt-auto pt-2 self-start text-[10px] font-display uppercase tracking-wider text-foreground/40 hover:text-foreground/70 inline-flex items-center gap-1">
        {ouvert ? "Masquer le détail" : "Détail"} <ChevronDown className={`w-3 h-3 transition-transform ${ouvert ? "rotate-180" : ""}`} />
      </button>
      {ouvert && <Detail def={def} />}
    </div>
  );
};

const Grille = ({ children, cols = 4 }: { children: React.ReactNode; cols?: 3 | 4 }) => (
  <div className={`grid grid-cols-1 sm:grid-cols-2 ${cols === 4 ? "lg:grid-cols-4" : "lg:grid-cols-3"} gap-px bg-foreground/10 border border-foreground/10`}>{children}</div>
);

const Section = ({ titre, intro, children, droite }: { titre: string; intro: string; children: React.ReactNode; droite?: React.ReactNode }) => (
  <section className="mb-14">
    <div className="flex flex-wrap items-end justify-between gap-3 mb-4">
      <div className="max-w-2xl">
        <h2 className="font-display text-sm md:text-base uppercase tracking-[0.2em]">{titre}</h2>
        <p className="font-body text-xs text-foreground/50 mt-1 leading-relaxed">{intro}</p>
      </div>
      {droite}
    </div>
    {children}
  </section>
);

const Indisponible = ({ raison }: { raison: string }) => (
  <div className="border border-dashed border-foreground/20 p-5 text-xs text-foreground/60 flex items-start gap-2">
    <AlertTriangle className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0" />
    <span>{raison}</span>
  </div>
);

const Graphe = ({ id, children, hauteur = 240 }: { id: keyof typeof GRAPHES; children: React.ReactElement; hauteur?: number }) => {
  const g = GRAPHES[id];
  return (
    <div className="border border-foreground/10 p-5">
      <h3 className="font-display text-[11px] uppercase tracking-[0.18em] text-foreground/70">{g.titre}</h3>
      <p className="font-body text-[11px] text-foreground/45 leading-relaxed mt-1 mb-4">{g.description}</p>
      <div style={{ height: hauteur }}>
        <ResponsiveContainer width="100%" height="100%">{children}</ResponsiveContainer>
      </div>
    </div>
  );
};

const Infobulle = ({ active, payload, label, lignes }: any) => {
  if (!active || !payload?.length) return null;
  const p = payload[0].payload;
  return (
    <div className="bg-background border border-foreground/15 shadow-sm px-3 py-2 text-[11px] font-body">
      <div className="font-display uppercase tracking-wider text-[10px] text-foreground/60 mb-1">{label}</div>
      {lignes(p).map(([k, v]: [string, string]) => (
        <div key={k} className="flex justify-between gap-4"><span className="text-foreground/55">{k}</span><span className="tabular-nums text-foreground">{v}</span></div>
      ))}
    </div>
  );
};

/* Couleurs des barres : encre du site (une seule série par graphe). */
const ENCRE = "hsl(var(--foreground))";
const AXE = { fontSize: 10, fill: "hsl(var(--foreground) / 0.5)" };

/* ------------------------------------------------------------------ */
/* Page                                                                */
/* ------------------------------------------------------------------ */
const AdminKpiPage = () => {
  const [mdp, setMdp] = useState<string>(() => { try { return sessionStorage.getItem(CLE_MDP) || ""; } catch { return ""; } });
  const [saisie, setSaisie] = useState("");
  const [donnees, setDonnees] = useState<Donnees | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [chargement, setChargement] = useState(false);

  const charger = useCallback(async (motDePasse: string, forcer = false) => {
    setChargement(true); setErreur(null);
    try {
      const r = await fetch(`/api/admin-kpi${forcer ? "?refresh=1" : ""}`, { headers: { "x-admin-password": motDePasse } });
      const j = await r.json().catch(() => ({}));
      if (r.status === 401) { setErreur("Mot de passe incorrect."); setMdp(""); try { sessionStorage.removeItem(CLE_MDP); } catch {} return; }
      if (!r.ok) { setErreur(j.erreur || `Erreur ${r.status}`); return; }
      setDonnees(j); setMdp(motDePasse); try { sessionStorage.setItem(CLE_MDP, motDePasse); } catch {}
    } catch (e) {
      setErreur("Impossible de joindre le serveur. Réessayer dans un instant.");
    } finally { setChargement(false); }
  }, []);

  useEffect(() => { if (mdp && !donnees) charger(mdp); }, [mdp, donnees, charger]);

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
        <SEOHead title="Tableau de bord — GOLDEALS CLUB" description="Espace d'administration." canonical="https://www.goldealsclub.com/admin" />
        <Header />
        <main className="flex-1 container mx-auto px-4 py-20 max-w-sm">
          <Lock className="w-5 h-5 text-foreground/30 mb-4" strokeWidth={1.5} />
          <h1 className="font-display text-2xl tracking-wider mb-2">Tableau de bord</h1>
          <p className="font-body text-xs text-foreground/50 mb-8">Accès réservé à l'administration de Goldeals Club.</p>
          <form onSubmit={(e) => { e.preventDefault(); if (saisie) charger(saisie); }} className="space-y-3">
            <label className="block font-display text-[10px] uppercase tracking-widest text-foreground/50" htmlFor="mdp">Mot de passe</label>
            <input
              id="mdp" type="password" autoComplete="current-password" value={saisie} onChange={(e) => setSaisie(e.target.value)}
              className="w-full border border-foreground/20 bg-transparent px-3 py-2.5 text-sm focus:outline-none focus:border-foreground/50"
            />
            <button type="submit" disabled={chargement || !saisie}
              className="w-full bg-foreground text-background py-2.5 text-[11px] font-display uppercase tracking-widest disabled:opacity-40">
              {chargement ? "Chargement…" : "Entrer"}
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
    ? ["moins de 20 %", "20-29 %", "30-49 %", "50 % et +"].map((k) => ({ tranche: k, offres: cat.tranches_remise![k] || 0 }))
    : [];
  const categories = Object.entries(cat?.categories || {}).map(([k, v]) => ({ cat: CATEGORIES_FR[k] || k, offres: v }));
  const offres50 = cat?.tranches_remise?.["50 % et +"];
  const vids = videos && videos.disponible ? videos.jours : [];
  const vidsPubliees = vids.reduce((s, j) => s + j.publiees, 0);
  const vidsPrevues = vids.reduce((s, j) => s + j.prevues, 0);
  const fab = cat?.fabrication?.dernier;

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <SEOHead title="Tableau de bord — GOLDEALS CLUB" description="Espace d'administration." canonical="https://www.goldealsclub.com/admin" />
      <Header />
      <main className="flex-1 container mx-auto px-4 py-10 md:py-14 max-w-6xl">
        {/* En-tête */}
        <div className="flex flex-wrap items-end justify-between gap-4 mb-12">
          <div>
            <p className="text-[10px] font-display uppercase tracking-[0.25em] text-foreground/40 mb-2">Administration</p>
            <h1 className="font-display text-3xl md:text-4xl tracking-wider">Tableau de bord</h1>
            <p className="font-body text-xs text-foreground/50 mt-2">
              Données à jour du {dateFr(donnees.genere, true)}{donnees.cache ? " (mémorisées il y a moins de 10 min)" : ""}.
              Cliquer sur <Info className="w-3 h-3 inline -mt-0.5" /> ou « Détail » pour comprendre chaque chiffre.
            </p>
          </div>
          <div className="flex gap-2">
            <button onClick={() => charger(mdp, true)} disabled={chargement}
              className="inline-flex items-center gap-2 border border-foreground/20 px-3 py-2 text-[10px] font-display uppercase tracking-widest hover:border-foreground/50 disabled:opacity-40">
              <RefreshCw className={`w-3.5 h-3.5 ${chargement ? "animate-spin" : ""}`} /> Actualiser
            </button>
            <button onClick={() => { try { sessionStorage.removeItem(CLE_MDP); } catch {} setDonnees(null); setMdp(""); }}
              className="inline-flex items-center gap-2 border border-foreground/20 px-3 py-2 text-[10px] font-display uppercase tracking-widest hover:border-foreground/50">
              <LogOut className="w-3.5 h-3.5" /> Quitter
            </button>
          </div>
        </div>

        {/* 1. Revenus */}
        <Section
          titre="Revenus & conversion"
          intro={`Ce que rapportent les liens Goldeals Club chez les partenaires Awin, sur les 30 derniers jours${awin && awin.disponible ? ` (${jourCourt(awin.periode.debut)} → ${jourCourt(awin.periode.fin)})` : ""}, comparé aux 30 jours d'avant.`}
        >
          {!awin || !awin.disponible || !calc ? (
            <Indisponible raison={(awin && "raison" in awin && awin.raison) || "Données Awin indisponibles."} />
          ) : (
            <>
              <Grille>
                <Carte id="commissions" valeur={eur(calc.c.commissions)} sous={`dont ${eur(calc.c.commissionsEnAttente)} en attente`} evolution={<Evolution actuel={calc.c.commissions} precedent={calc.p.commissions} />} />
                <Carte id="commissionsValidees" valeur={eur(calc.c.commissionsValidees)} sous={`${nb(calc.c.ventesValidees)} vente(s) validée(s), ${nb(calc.c.ventesRefusees)} refusée(s)`} />
                <Carte id="ventes" valeur={nb(calc.c.ventes)} sous={`${nb(calc.c.ventesEnAttente)} en attente de validation`} evolution={<Evolution actuel={calc.c.ventes} precedent={calc.p.ventes} />} />
                <Carte id="clics" valeur={nb(calc.c.clics)} evolution={<Evolution actuel={calc.c.clics} precedent={calc.p.clics} />} />
                <Carte id="conversion" valeur={pct(calc.conv, 2)} evolution={calc.conv != null && calc.convP != null ? <Evolution actuel={calc.conv} precedent={calc.convP} /> : undefined}
                  alerte={calc.conv != null && calc.c.clics >= 200 && calc.conv < 1 ? "Sous le repère de 1 %" : undefined} />
                <Carte id="epc" valeur={calc.epc != null ? eur(calc.epc, 3) : "—"} evolution={calc.epc != null && calc.epcP != null ? <Evolution actuel={calc.epc} precedent={calc.epcP} /> : undefined} />
                <Carte id="panier" valeur={eur(calc.panier)} evolution={calc.panier != null && calc.panierP != null ? <Evolution actuel={calc.panier} precedent={calc.panierP} /> : undefined} />
                <div className="bg-background p-5 hidden lg:block" aria-hidden />
              </Grille>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mt-6">
                <Graphe id="clicsParJour">
                  <BarChart data={awin.parJour.map((d) => ({ ...d, jour: jourCourt(d.date) }))} margin={{ top: 4, right: 4, left: -18, bottom: 0 }} barCategoryGap={4}>
                    <CartesianGrid vertical={false} stroke="hsl(var(--foreground) / 0.08)" />
                    <XAxis dataKey="jour" tick={AXE} tickLine={false} axisLine={false} interval={1} />
                    <YAxis tick={AXE} tickLine={false} axisLine={false} allowDecimals={false} />
                    <Tooltip cursor={{ fill: "hsl(var(--foreground) / 0.05)" }}
                      content={<Infobulle lignes={(p: any) => [["Clics", nb(p.clics)], ["Ventes", nb(p.ventes)], ["Commissions", eur(p.commissions)]]} />} />
                    <Bar dataKey="clics" fill={ENCRE} radius={[4, 4, 0, 0]} />
                  </BarChart>
                </Graphe>

                <div className="border border-foreground/10 p-5">
                  <h3 className="font-display text-[11px] uppercase tracking-[0.18em] text-foreground/70">{GRAPHES.partenairesAwin.titre}</h3>
                  <p className="font-body text-[11px] text-foreground/45 leading-relaxed mt-1 mb-4">{GRAPHES.partenairesAwin.description}</p>
                  {awin.partenaires.length === 0 ? (
                    <p className="text-xs text-foreground/50">Aucun clic enregistré sur la période.</p>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-[11px] tabular-nums">
                        <thead>
                          <tr className="text-left font-display uppercase tracking-wider text-[9px] text-foreground/45 border-b border-foreground/10">
                            <th className="py-2 pr-2 font-normal">Partenaire</th>
                            <th className="py-2 px-2 font-normal text-right">Clics</th>
                            <th className="py-2 px-2 font-normal text-right">Ventes</th>
                            <th className="py-2 px-2 font-normal text-right">CA</th>
                            <th className="py-2 px-2 font-normal text-right">Commissions</th>
                            <th className="py-2 pl-2 font-normal text-right">EPC</th>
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
                </div>
              </div>
            </>
          )}
        </Section>

        {/* 2. Audience */}
        <Section titre="Audience" intro="Qui voit Goldeals Club : abonnés aux réseaux sociaux (relevés chaque nuit) et visites du site (mesurées par Vercel).">
          <Grille cols={3}>
            <Carte id="instagram" valeur={nb(cat?.reseaux?.instagram?.abonnes)}
              sous={cat?.reseaux?.instagram?.publications ? `${nb(cat.reseaux.instagram.publications)} publications` : cat?.reseaux?.instagram ? undefined : "Relevé à partir de la prochaine nuit"} />
            <Carte id="facebook" valeur={nb(cat?.reseaux?.facebook?.abonnes)} sous={cat?.reseaux?.facebook ? undefined : "Relevé à partir de la prochaine nuit"} />
            <div className="bg-background p-5 flex flex-col">
              <h3 className="font-display text-[10px] uppercase tracking-[0.18em] text-foreground/50">{KPI.visites.titre}</h3>
              <p className="font-body text-[11px] text-foreground/55 leading-relaxed mt-2">{KPI.visites.resume}</p>
              <p className="font-body text-[11px] text-foreground/45 leading-relaxed mt-2">{KPI.visites.lecture}</p>
              <a href="https://vercel.com/goldealsclub-3631/goldealsclub/analytics" target="_blank" rel="noopener noreferrer"
                className="mt-auto pt-3 self-start inline-flex items-center gap-1.5 text-[10px] font-display uppercase tracking-widest border-b border-foreground/30 hover:border-foreground pb-0.5">
                Ouvrir les statistiques de visite <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          </Grille>
        </Section>

        {/* 3. Catalogue */}
        <Section
          titre="Catalogue"
          intro={`Les offres affichées sur le site aujourd'hui, fabriquées chaque nuit à partir des flux des partenaires${cat?.maj ? ` — dernière mise à jour le ${dateFr(cat.maj, true)}` : ""}.`}
        >
          {!cat?.disponible ? <Indisponible raison={cat?.raison || "Catalogue illisible."} /> : (
            <>
              <Grille>
                <Carte id="offres" valeur={nb(cat.offres)} sous={offres50 != null ? `dont ${nb(offres50)} à −50 % et plus` : undefined} />
                <Carte id="partenaires" valeur={nb(cat.partenaires)} />
                <Carte id="remise" valeur={cat.remise_moyenne != null ? `−${cat.remise_moyenne} %` : "—"} />
                <Carte id="prixMedian" valeur={eur(cat.prix_median)} sous={cat.marques ? `${nb(cat.marques)} marques au catalogue` : undefined} />
              </Grille>

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mt-6">
                <div className="border border-foreground/10 p-5 lg:col-span-1">
                  <h3 className="font-display text-[11px] uppercase tracking-[0.18em] text-foreground/70">{GRAPHES.offresParPartenaire.titre}</h3>
                  <p className="font-body text-[11px] text-foreground/45 leading-relaxed mt-1 mb-4">{GRAPHES.offresParPartenaire.description}</p>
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
                </div>
                <Graphe id="tranchesRemise" hauteur={260}>
                  <BarChart data={tranches} margin={{ top: 4, right: 4, left: -14, bottom: 0 }} barCategoryGap={10}>
                    <CartesianGrid vertical={false} stroke="hsl(var(--foreground) / 0.08)" />
                    <XAxis dataKey="tranche" tick={AXE} tickLine={false} axisLine={false} />
                    <YAxis tick={AXE} tickLine={false} axisLine={false} allowDecimals={false} />
                    <Tooltip cursor={{ fill: "hsl(var(--foreground) / 0.05)" }} content={<Infobulle lignes={(p: any) => [["Offres", nb(p.offres)]]} />} />
                    <Bar dataKey="offres" fill={ENCRE} radius={[4, 4, 0, 0]} />
                  </BarChart>
                </Graphe>
                <Graphe id="categories" hauteur={260}>
                  <BarChart data={categories} layout="vertical" margin={{ top: 0, right: 8, left: 8, bottom: 0 }} barCategoryGap={4}>
                    <XAxis type="number" tick={AXE} tickLine={false} axisLine={false} allowDecimals={false} />
                    <YAxis type="category" dataKey="cat" tick={AXE} tickLine={false} axisLine={false} width={96} />
                    <Tooltip cursor={{ fill: "hsl(var(--foreground) / 0.05)" }} content={<Infobulle lignes={(p: any) => [["Offres", nb(p.offres)]]} />} />
                    <Bar dataKey="offres" fill={ENCRE} radius={[0, 4, 4, 0]} />
                  </BarChart>
                </Graphe>
              </div>
            </>
          )}
        </Section>

        {/* 4. Production */}
        <Section titre="Production automatique" intro="Ce que les tâches automatiques ont produit : vidéos quotidiennes et fabrication du catalogue.">
          <Grille cols={3}>
            <Carte id="videos" valeur={vidsPrevues ? `${vidsPubliees} / ${vidsPrevues}` : "—"}
              alerte={vidsPrevues && vidsPubliees < vidsPrevues ? `${vidsPrevues - vidsPubliees} vidéo(s) non publiée(s)` : undefined} />
            <Carte id="fabrication" valeur={fab ? (fab.resultat === "success" ? "Réussi" : "Échec") : "—"} sous={fab ? dateFr(fab.date, true) : undefined}
              alerte={fab && fab.resultat !== "success" ? "Le site garde le catalogue précédent" : undefined} />
            <div className="bg-background p-5">
              <h3 className="font-display text-[10px] uppercase tracking-[0.18em] text-foreground/50">Pages utiles</h3>
              <ul className="mt-3 space-y-2 text-[11px]">
                <li><Link to="/media-kit" className="underline hover:text-foreground/70">Media kit (page pour les marques)</Link></li>
                <li><a href="https://ui.awin.com/awin/affiliate/2806680" target="_blank" rel="noopener noreferrer" className="underline hover:text-foreground/70">Compte Awin</a></li>
                <li><a href="https://github.com/goldealsclub/goldealsclub/actions" target="_blank" rel="noopener noreferrer" className="underline hover:text-foreground/70">Tâches automatiques (GitHub)</a></li>
              </ul>
            </div>
          </Grille>

          {videos && "raison" in videos ? <div className="mt-6"><Indisponible raison={videos.raison} /></div> : vids.length > 0 && (
            <div className="border border-foreground/10 p-5 mt-6">
              <h3 className="font-display text-[11px] uppercase tracking-[0.18em] text-foreground/70">{GRAPHES.videosGrille.titre}</h3>
              <p className="font-body text-[11px] text-foreground/45 leading-relaxed mt-1 mb-4">{GRAPHES.videosGrille.description}</p>
              <div className="overflow-x-auto">
                <table className="text-[11px]">
                  <thead>
                    <tr className="font-display uppercase tracking-wider text-[9px] text-foreground/45">
                      <th className="text-left font-normal pr-4 pb-2">Thème</th>
                      {vids.map((j) => <th key={j.jour} className="font-normal px-2 pb-2 whitespace-nowrap">{jourCourt(j.jour)}</th>)}
                    </tr>
                  </thead>
                  <tbody>
                    {["sneakers", "vetements", "accessoires", "enfants"].map((t) => (
                      <tr key={t}>
                        <td className="pr-4 py-1.5 text-foreground/70">{THEMES_FR[t]}</td>
                        {vids.map((j) => {
                          const v = j.themes.find((x) => x.theme === t);
                          return (
                            <td key={j.jour} className="px-2 py-1.5 text-center">
                              {!v ? <span className="text-foreground/25">·</span> : v.publiee
                                ? <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-emerald-600/10 text-emerald-700 dark:text-emerald-400" title="Publiée"><Check className="w-3 h-3" strokeWidth={2.5} /><span className="sr-only">Publiée</span></span>
                                : <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-red-600/10 text-red-700 dark:text-red-400" title="Non publiée"><X className="w-3 h-3" strokeWidth={2.5} /><span className="sr-only">Non publiée</span></span>}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </Section>

        <p className="font-body text-[11px] text-foreground/35">
          L'ancien tableau de bord (statistiques internes, comptes utilisateurs) dépend de la base Supabase, bloquée depuis le 1er novembre :{" "}
          <Link to="/admin/ancien" className="underline">ancienne version</Link>.
        </p>
      </main>
      <Footer />
    </div>
  );
};

export default AdminKpiPage;
