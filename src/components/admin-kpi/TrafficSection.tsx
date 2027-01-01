import { LineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid, Legend } from "recharts";
import { ExternalLink, Info } from "lucide-react";
import { useAdminT } from "@/lib/admin-i18n";
import type { KpiDef } from "@/lib/admin-kpi-definitions";
import { Carte, Grille, Evolution, Indisponible, Cadre, Graphe, AXE, type Mesure } from "./ui";

/* Types de /api/admin-trafic */
type Indic = { mesure: Mesure; visites: number | null; pagesVues: number | null; clics: number | null; favoris: number | null; pagesParVisite: number | null; tauxClic: number | null };
type Ligne = { nom: string; n: number; autres?: number };
export type DonneesTrafic =
  | { disponible: false; raison: string }
  | {
      disponible: true;
      periode: { debut: string; fin: string; granularite: string; jours: number };
      mesure: { debut: string | null; mesureDepuis: string | null; misEnService: string | null };
      kpi: Indic;
      precedent: Indic | null;
      serie: { debut: string; fin: string; heure?: string; mesure: Mesure; visites: number | null; pagesVues: number | null; clics: number | null }[];
      sources: Ligne[];
      liensReseaux?: Ligne[];
      appareils: Ligne[];
      pages: Ligne[];
      offresCliquees: { id: string; clics: number; favoris: number; titre?: string; marque?: string; marchand?: string; lien?: string }[];
      offresCliqueesTotal: number;
      marchands: Ligne[];
      clicsDetail?: { reseaux: Ligne[]; zones: Ligne[]; emplacements: Ligne[]; appareils: Ligne[]; campagnes: Ligne[]; sources: Ligne[] };
      partages?: {
        ouvertures: number; reussis: number; erreurs: number; visites: number; clics: number;
        canaux: Ligne[]; actions: Ligne[]; emplacements: Ligne[]; erreursParCanal: Ligne[]; visitesParCanal: Ligne[];
        offres: { id: string; partages: number; clics: number; titre?: string; marque?: string; marchand?: string }[];
      };
    };

// Palette catégorielle validée (même ordre que la section Réseaux sociaux).
const COUL = { visites: "var(--tr-1)", pagesVues: "var(--tr-2)", clics: "var(--tr-3)" } as const;
const PALETTE_CSS = `
.tr-root{--tr-1:#257de0;--tr-2:#f47230;--tr-3:#00b894}
.dark .tr-root{--tr-1:#338ced;--tr-2:#e76624;--tr-3:#00a888}`;

const D = (titre: string, resume: string, calcul: string, lecture: string, en: boolean): KpiDef => ({
  titre, resume, calcul,
  source: en ? "Goldeals Club site — anonymous daily counters (no cookie, no identifier), stored in Upstash Redis." : "Site Goldeals Club — compteurs anonymes par jour (sans cookie ni identifiant), stockés dans Upstash Redis.",
  frequence: en ? "Live (the dashboard re-reads today's figures every minute)." : "En direct (les chiffres du jour sont relus chaque minute).",
  lecture,
});

const TXT = {
  fr: {
    defs: (en = false) => ({
      visites: D("Visites", "Nombre de visites du site sur la période.", "Une visite = la première page ouverte dans un onglet ; les pages suivantes du même onglet ne comptent pas comme de nouvelles visites. Robots exclus.", "C'est l'indicateur principal d'audience : il montre si les vidéos et les réseaux amènent du monde.", en),
      pagesVues: D("Pages vues", "Nombre total de pages affichées.", "Chaque page affichée compte une fois (un rechargement immédiat de la même page n'est pas recompté).", "Plus il y a de pages par visite, plus les visiteurs explorent les offres.", en),
      clics: D("Clics vers les marchands", "Clics sur « Voir l'offre » qui envoient le visiteur chez le marchand.", "Chaque clic sur un lien d'offre compte une fois. Le taux de clic = clics ÷ visites.", "C'est l'étape qui précède une vente Awin : plus le taux de clic est élevé, plus le site convertit.", en),
      favoris: D("Favoris ajoutés", "Offres ajoutées aux favoris par les visiteurs.", "Chaque ajout aux favoris compte une fois (les retraits ne sont pas déduits).", "Signale les offres qui intéressent sans forcément déclencher un clic immédiat.", en),
    }),
    pagesParVisite: (v: string) => `${v} pages par visite`, tauxClic: (v: string) => `${v} % des visites`,
    serie: { titre: "Évolution du trafic", description: "Visites, pages vues et clics vers les marchands par heure (période d'un jour), par jour, par semaine ou par mois selon la période." },
    noms: { visites: "Visites", pagesVues: "Pages vues", clics: "Clics marchands" } as Record<string, string>,
    sources: { titre: "D'où viennent les visiteurs", description: "Source de chaque visite : lien suivi (paramètre utm_source), sinon site précédent ; « accès direct » = adresse tapée, favori ou appli qui masque sa provenance." },
    liens: { titre: "Clics sur nos liens dans les réseaux", description: "Passages par goldealsclub.com/instagram, /tiktok, /facebook, /youtube et /telegram (liens des bios et du canal Telegram). Comptés pour tous les visiteurs, même sans accord dans le bandeau cookies." },
    appareils: "Appareils", pages: { titre: "Pages les plus vues", description: "Pages du site classées par nombre d'affichages." },
    offres: { titre: "Offres les plus cliquées", description: "Offres qui ont envoyé le plus de visiteurs chez le marchand sur la période." },
    marchands: { titre: "Clics par marchand", description: "Répartition des clics sortants par marchand." },
    col: { offre: "Offre", marchand: "Marchand", clics: "Clics", favoris: "Favoris", page: "Page", vues: "Vues", part: "Part" },
    aucune: "Aucune donnée sur cette période.", ouvrir: "Ouvrir l'offre",
    depuis: (j: string) => `Mesure en place depuis le ${j}.`,
    demarre: "Mesure mise en service aujourd'hui : les chiffres se remplissent au fil des visites ; les comparaisons seront possibles une fois une période complète mesurée.",
    attente: "Mesure prête : en attente des premières visites.",
    partielle: "La période commence avant la mise en service : seuls les jours mesurés sont comptés.",
    indispo: { collecte_non_configuree: "Mesure non configurée (base Upstash Redis absente).", base_injoignable: "Base de mesure injoignable pour le moment.", defaut: "Trafic indisponible pour le moment." } as Record<string, string>,
    consent: "Seuls les visiteurs qui acceptent la mesure d'audience dans le bandeau cookies sont comptés : les chiffres sont donc un minimum.",
    inconnue: "lien hors catalogue",
    autres: (n: number) => `Autres (${n})`,
    surTotal: (a: number, b: number) => `${a} premières sur ${b} offres cliquées.`,
  },
  en: {
    defs: () => ({
      visites: D("Visits", "Number of site visits over the period.", "A visit = the first page opened in a tab; further pages in the same tab do not count as new visits. Bots excluded.", "The main audience indicator: it shows whether the videos and social networks bring people in.", true),
      pagesVues: D("Page views", "Total number of pages displayed.", "Each page displayed counts once (an immediate reload of the same page is not counted again).", "More pages per visit means visitors explore more deals.", true),
      clics: D("Clicks to merchants", "Clicks on \"See the deal\" that send the visitor to the merchant.", "Each click on a deal link counts once. Click rate = clicks ÷ visits.", "This is the step before an Awin sale: the higher the click rate, the better the site converts.", true),
      favoris: D("Favourites added", "Deals added to favourites by visitors.", "Each addition counts once (removals are not deducted).", "Shows deals that attract interest without necessarily triggering an immediate click.", true),
    }),
    pagesParVisite: (v: string) => `${v} pages per visit`, tauxClic: (v: string) => `${v}% of visits`,
    serie: { titre: "Traffic trend", description: "Visits, page views and clicks to merchants per hour (one-day period), per day, week or month depending on the period." },
    noms: { visites: "Visits", pagesVues: "Page views", clics: "Merchant clicks" } as Record<string, string>,
    sources: { titre: "Where visitors come from", description: "Source of each visit: tracked link (utm_source parameter), otherwise previous site; \"accès direct\" = typed address, bookmark or an app that hides its origin." },
    liens: { titre: "Clicks on our social links", description: "Visits through goldealsclub.com/instagram, /tiktok, /facebook, /youtube and /telegram (bio links and the Telegram channel). Counted for every visitor, even without cookie-banner consent." },
    appareils: "Devices", pages: { titre: "Most viewed pages", description: "Site pages ranked by number of views." },
    offres: { titre: "Most clicked deals", description: "Deals that sent the most visitors to the merchant over the period." },
    marchands: { titre: "Clicks by merchant", description: "Outbound clicks broken down by merchant." },
    col: { offre: "Deal", marchand: "Merchant", clics: "Clicks", favoris: "Favs", page: "Page", vues: "Views", part: "Share" },
    aucune: "No data for this period.", ouvrir: "Open the deal",
    depuis: (j: string) => `Tracking in place since ${j}.`,
    demarre: "Tracking started today: figures fill up as visits come in; comparisons will be possible once a full period has been measured.",
    attente: "Tracking ready: waiting for the first visits.",
    partielle: "The period starts before tracking began: only measured days are counted.",
    indispo: { collecte_non_configuree: "Tracking not configured (Upstash Redis database missing).", base_injoignable: "Tracking database unreachable right now.", defaut: "Traffic unavailable right now." } as Record<string, string>,
    consent: "Only visitors who accept audience measurement in the cookie banner are counted, so figures are a minimum.",
    inconnue: "link outside the catalogue",
    autres: (n: number) => `Others (${n})`,
    surTotal: (a: number, b: number) => `Top ${a} of ${b} clicked deals.`,
  },
};

const NOMS_SOURCES: Record<string, string> = { pub_instagram: "Pub Instagram", pub_facebook: "Pub Facebook", pub_tiktok: "Pub TikTok", instagram: "Instagram", tiktok: "TikTok", facebook: "Facebook", youtube: "YouTube", telegram: "Telegram", google: "Google", bing: "Bing", awin: "Awin", "accès direct": "Accès direct", "autres moteurs": "Autres moteurs", mobile: "Mobile", ordinateur: "Ordinateur", tablette: "Tablette" };

/** Liste classée avec barre de proportion (la valeur est toujours écrite). */
function Barres({ lignes, total, nb, couleur = "bg-foreground/70", majuscule = true, autres }: { lignes: Ligne[]; total: number; nb: (n: number) => string; couleur?: string; majuscule?: boolean; autres: (n: number) => string }) {
  const max = Math.max(1, ...lignes.map((l) => l.n));
  return (
    <ul className="space-y-2">
      {lignes.map((l) => (
        <li key={l.nom} className="text-[11px]">
          <div className="flex justify-between gap-3 mb-1">
            <span className={`truncate ${l.autres ? "italic text-foreground/60" : ""}`}>{l.autres ? autres(l.autres) : majuscule ? NOMS_SOURCES[l.nom] || l.nom : l.nom}</span>
            <span className="tabular-nums text-foreground/70 shrink-0">{nb(l.n)} <span className="text-foreground/40">· {total ? Math.round((l.n / total) * 100) : 0} %</span></span>
          </div>
          <div className="h-1.5 bg-foreground/[0.06]"><div className={`h-full ${couleur} rounded-r-[2px]`} style={{ width: `${(l.n / max) * 100}%` }} /></div>
        </li>
      ))}
    </ul>
  );
}

export default function TrafficSection({ donnees, chargement, erreur }: { donnees: DonneesTrafic | null; chargement: boolean; erreur: string | null }) {
  const { lang, nb, jour } = useAdminT();
  const t = TXT[lang === "en" ? "en" : "fr"];
  const en = lang === "en";
  if (erreur && !donnees) return <Indisponible raison={t.indispo.defaut} />;
  if (!donnees) return <div className="h-40 bg-foreground/[0.03] animate-pulse" />;
  if (!donnees.disponible) { const r = (donnees as { raison: string }).raison; return <Indisponible raison={t.indispo[r] || t.indispo.defaut} />; }

  const d = donnees as Extract<DonneesTrafic, { disponible: true }>;
  const K = t.defs();
  const cur = d.kpi, prec = d.precedent;
  const n = (v: number | null) => (v == null ? "—" : nb(v));
  const dec = (v: number) => v.toLocaleString(lang === "en" ? "en-GB" : "fr-FR", { maximumFractionDigits: 1 });
  const serie = d.serie.map((s) => s.heure != null
    ? { ...s, etiquette: `${s.heure} h`, etiquetteLongue: `${jour(s.debut, true)}, ${s.heure} h – ${s.heure} h 59` }
    : { ...s, etiquette: jour(s.debut), etiquetteLongue: s.debut === s.fin ? jour(s.debut, true) : `${jour(s.debut)} → ${jour(s.fin, true)}` });
  const totalSources = d.sources.reduce((a, l) => a + l.n, 0);
  const totalApp = d.appareils.reduce((a, l) => a + l.n, 0);
  const liens = d.liensReseaux || [];
  const totalLiens = liens.reduce((a, l) => a + l.n, 0);
  const totalClics = d.marchands.reduce((a, l) => a + l.n, 0);
  const totalPages = d.pages.reduce((a, l) => a + l.n, 0);
  const statut = !d.mesure.debut ? t.attente
    : cur.mesure === "complete" ? t.depuis(jour(d.mesure.debut, true))
    : d.mesure.mesureDepuis && d.mesure.mesureDepuis > d.periode.fin ? t.demarre : t.partielle;

  return (
    <div className={`tr-root ${chargement ? "opacity-60 transition-opacity" : "transition-opacity"}`}>
      <style>{PALETTE_CSS}</style>
      <p className="text-[11px] text-foreground/55 mb-4 inline-flex items-start gap-1.5"><Info className="w-3.5 h-3.5 mt-px shrink-0" />{statut} {t.consent}</p>

      <Grille cols={4}>
        <Carte def={K.visites} valeur={n(cur.visites)} mesure={cur.mesure}
          evolution={<Evolution actuel={cur.visites} precedent={prec?.visites} comparable={!!prec} />} />
        <Carte def={K.pagesVues} valeur={n(cur.pagesVues)} mesure={cur.mesure}
          sous={cur.pagesParVisite != null ? t.pagesParVisite(dec(cur.pagesParVisite)) : undefined}
          evolution={<Evolution actuel={cur.pagesVues} precedent={prec?.pagesVues} comparable={!!prec} />} />
        <Carte def={K.clics} valeur={n(cur.clics)} mesure={cur.mesure}
          sous={cur.tauxClic != null ? t.tauxClic(dec(cur.tauxClic)) : undefined}
          evolution={<Evolution actuel={cur.clics} precedent={prec?.clics} comparable={!!prec} />} />
        <Carte def={K.favoris} valeur={n(cur.favoris)} mesure={cur.mesure}
          evolution={<Evolution actuel={cur.favoris} precedent={prec?.favoris} comparable={!!prec} />} />
      </Grille>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mt-6">
        <div className="lg:col-span-2">
          <Graphe titre={t.serie.titre} description={t.serie.description} hauteur={260}>
            <LineChart data={serie} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
              <CartesianGrid vertical={false} stroke="hsl(var(--foreground) / 0.08)" />
              <XAxis dataKey="etiquette" tick={AXE} tickLine={false} axisLine={false} minTickGap={12} />
              <YAxis tick={AXE} tickLine={false} axisLine={false} allowDecimals={false} />
              <Tooltip contentStyle={{ fontSize: 11, background: "hsl(var(--background))", border: "1px solid hsl(var(--foreground) / 0.15)", borderRadius: 0 }}
                labelFormatter={(_, p) => (p?.[0]?.payload as { etiquetteLongue?: string })?.etiquetteLongue || ""}
                formatter={(v: number | null, k: string) => [v == null ? "—" : nb(v), t.noms[k] || k]} />
              <Legend formatter={(v: string) => <span className="text-[11px] text-foreground/70">{t.noms[v] || v}</span>} iconType="circle" iconSize={8} />
              {(["visites", "pagesVues", "clics"] as const).map((k) => (
                <Line key={k} dataKey={k} name={k} stroke={COUL[k]} strokeWidth={2} dot={{ r: 3, strokeWidth: 0, fill: COUL[k] }} activeDot={{ r: 5 }} connectNulls={false} isAnimationActive={false} />
              ))}
            </LineChart>
          </Graphe>
        </div>
        <Cadre titre={t.sources.titre} description={t.sources.description}>
          {d.sources.length ? <Barres lignes={d.sources} total={totalSources} nb={nb} autres={t.autres} couleur="bg-[var(--tr-1)]" /> : <p className="text-xs text-foreground/50">{t.aucune}</p>}
          <div className="mt-5 pt-4 border-t border-foreground/10">
            <h4 className="font-display text-[9px] uppercase tracking-wider text-foreground/45 mb-1">{t.liens.titre}</h4>
            <p className="text-[10px] text-foreground/45 mb-2">{t.liens.description}</p>
            {liens.length ? <Barres lignes={liens} total={totalLiens} nb={nb} autres={t.autres} couleur="bg-[var(--tr-2)]" /> : <p className="text-xs text-foreground/50">{t.aucune}</p>}
          </div>
          {d.appareils.length > 0 && (
            <div className="mt-5 pt-4 border-t border-foreground/10">
              <h4 className="font-display text-[9px] uppercase tracking-wider text-foreground/45 mb-2">{t.appareils}</h4>
              <Barres lignes={d.appareils} total={totalApp} nb={nb} autres={t.autres} />
            </div>
          )}
        </Cadre>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mt-6">
        <div className="lg:col-span-2">
          <Cadre titre={t.offres.titre} description={t.offres.description}>
            {d.offresCliquees.length ? (
              <div className="overflow-x-auto">
                <table className="w-full text-[11px] tabular-nums">
                  <thead>
                    <tr className="text-left font-display uppercase tracking-wider text-[9px] text-foreground/45 border-b border-foreground/10">
                      <th className="py-2 pr-2 font-normal">{t.col.offre}</th><th className="py-2 pr-2 font-normal hidden sm:table-cell">{t.col.marchand}</th>
                      <th className="py-2 pr-2 font-normal text-right">{t.col.clics}</th><th className="py-2 pr-2 font-normal text-right">{t.col.favoris}</th><th className="py-2 font-normal" />
                    </tr>
                  </thead>
                  <tbody>
                    {d.offresCliquees.map((o) => (
                      <tr key={o.id} className="border-b border-foreground/5">
                        <td className="py-2 pr-2 max-w-[320px]">
                          {o.titre ? <><span className="text-foreground/50">{o.marque} · </span>{o.titre}</> : <><span className="text-foreground/45 italic">{t.inconnue}</span> <span className="text-foreground/40 break-all">{o.id}</span></>}
                          <div className="sm:hidden text-foreground/50 mt-0.5">{o.marchand || ""}</div>
                        </td>
                        <td className="py-2 pr-2 text-foreground/70 hidden sm:table-cell">{o.marchand || "—"}</td>
                        <td className="py-2 pr-2 text-right">{nb(o.clics)}</td>
                        <td className="py-2 pr-2 text-right text-foreground/70">{nb(o.favoris)}</td>
                        <td className="py-2 text-right">{o.lien && <a href={o.lien} target="_blank" rel="noopener noreferrer" title={t.ouvrir} aria-label={t.ouvrir} className="text-foreground/40 hover:text-foreground"><ExternalLink className="w-3.5 h-3.5 inline" /></a>}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {d.offresCliqueesTotal > d.offresCliquees.length && <p className="text-[10px] text-foreground/45 mt-2">{t.surTotal(d.offresCliquees.length, d.offresCliqueesTotal)}</p>}
              </div>
            ) : <p className="text-xs text-foreground/50">{t.aucune}</p>}
          </Cadre>
        </div>
        <div className="space-y-6">
          <Cadre titre={t.marchands.titre} description={t.marchands.description}>
            {d.marchands.length ? <Barres lignes={d.marchands} total={totalClics} nb={nb} autres={t.autres} couleur="bg-[var(--tr-3)]" /> : <p className="text-xs text-foreground/50">{t.aucune}</p>}
          </Cadre>
          {d.clicsDetail && (
            <Cadre titre={en ? "Outbound clicks in detail" : "Clics vers les boutiques en détail"}
              description={en ? "By affiliate network, card area, page placement, device, campaign and traffic source (since 2 January 2027, visitors who accepted analytics)." : "Par réseau d'affiliation, zone de la carte (photo, titre, prix, bouton), emplacement, appareil, campagne et source de la visite (depuis le 2 janvier 2027, visiteurs ayant accepté la mesure d'audience)."}>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                {([["reseaux", en ? "Network" : "Réseau"], ["zones", en ? "Card area" : "Zone cliquée"], ["emplacements", en ? "Placement" : "Emplacement"], ["appareils", en ? "Device" : "Appareil"], ["campagnes", en ? "Campaign" : "Campagne"], ["sources", en ? "Traffic source" : "Source"]] as const).map(([cle, titre]) => {
                  const lignes = d.clicsDetail![cle];
                  const total = lignes.reduce((a, l) => a + l.n, 0);
                  return (
                    <div key={cle}>
                      <h4 className="font-display text-[9px] uppercase tracking-wider text-foreground/45 mb-2">{titre}</h4>
                      {lignes.length ? <Barres lignes={lignes} total={total} nb={nb} autres={t.autres} couleur="bg-[var(--tr-3)]" majuscule={false} /> : <p className="text-xs text-foreground/50">{en ? "No data yet" : "Pas encore de données"}</p>}
                    </div>
                  );
                })}
              </div>
            </Cadre>
          )}
          {d.partages && (
            <Cadre titre={en ? "Shares and organic acquisition" : "Partages et acquisition organique"}
              description={en ? "Share window openings, shares by app (copies that failed are counted as errors, never as shares), visits and outbound clicks from shared links (utm_source=partage). The phone's own share sheet does not tell which app was chosen: it is counted as « natif »." : "Ouvertures de la fenêtre de partage, partages par application (une copie échouée est comptée en erreur, jamais comme un partage), visites et clics vers les boutiques venus des liens partagés (utm_source=partage). Le partage du téléphone ne dit pas quelle application a été choisie : il est compté « natif »."}>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 mb-5">
                {([[en ? "Openings" : "Ouvertures", d.partages.ouvertures], [en ? "Shares" : "Partages", d.partages.reussis], [en ? "Errors" : "Erreurs", d.partages.erreurs], [en ? "Visits from shares" : "Visites venues d'un partage", d.partages.visites], [en ? "Clicks from shares" : "Clics venus d'un partage", d.partages.clics]] as const).map(([l, v]) => (
                  <div key={l} className="border border-foreground/10 p-3">
                    <p className="font-display text-[9px] uppercase tracking-wider text-foreground/50">{l}</p>
                    <p className="font-display text-xl mt-1">{nb(v)}</p>
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                {([["canaux", en ? "App used" : "Application utilisée"], ["visitesParCanal", en ? "Visits by app" : "Visites par application"], ["emplacements", en ? "Placement" : "Emplacement"], ["actions", en ? "Action" : "Action"], ["erreursParCanal", en ? "Errors by app" : "Erreurs par application"]] as const).map(([cle, titre]) => {
                  const lignes = d.partages![cle];
                  const total = lignes.reduce((a, l) => a + l.n, 0);
                  return (
                    <div key={cle}>
                      <h4 className="font-display text-[9px] uppercase tracking-wider text-foreground/45 mb-2">{titre}</h4>
                      {lignes.length ? <Barres lignes={lignes} total={total} nb={nb} autres={t.autres} couleur="bg-[var(--tr-2)]" majuscule={false} /> : <p className="text-xs text-foreground/50">{en ? "No data yet" : "Pas encore de données"}</p>}
                    </div>
                  );
                })}
                <div>
                  <h4 className="font-display text-[9px] uppercase tracking-wider text-foreground/45 mb-2">{en ? "Most shared deals" : "Offres les plus partagées"}</h4>
                  {d.partages.offres.length ? (
                    <ul className="space-y-1.5">
                      {d.partages.offres.map((o) => (
                        <li key={o.id} className="flex justify-between gap-3 text-xs font-body">
                          <a href={`/deal/${o.id}`} target="_blank" rel="noreferrer" className="truncate hover:underline">{[o.marque, o.titre].filter(Boolean).join(" · ") || o.id}</a>
                          <span className="shrink-0 text-foreground/60">{nb(o.partages)} · {nb(o.clics)} {en ? "clicks" : "clics"}</span>
                        </li>
                      ))}
                    </ul>
                  ) : <p className="text-xs text-foreground/50">{en ? "No data yet" : "Pas encore de données"}</p>}
                </div>
              </div>
            </Cadre>
          )}
          <Cadre titre={t.pages.titre} description={t.pages.description}>
            {d.pages.length ? <Barres lignes={d.pages} total={totalPages} nb={nb} autres={t.autres} couleur="bg-[var(--tr-2)]" majuscule={false} /> : <p className="text-xs text-foreground/50">{t.aucune}</p>}
          </Cadre>
        </div>
      </div>
    </div>
  );
}
