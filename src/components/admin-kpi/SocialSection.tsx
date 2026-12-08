import { LineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid, Legend } from "recharts";
import { AlertTriangle, AlertOctagon, Info, Check, X, Copy, Clock, Minus, ExternalLink } from "lucide-react";
import { kpiDefs, graphesDefs } from "@/lib/admin-kpi-definitions";
import { useAdminT } from "@/lib/admin-i18n";
import { Carte, Grille, Evolution, Indisponible, Cadre, Graphe, Choix, AXE } from "./ui";
import type { Params } from "./DealsExplorer";

/* ------------------------------------------------------------------ */
/* Types de /api/admin-reseaux                                         */
/* ------------------------------------------------------------------ */
type Compteurs = { publications: number; vues: number | null; likes: number | null; commentaires: number | null; partages: number | null; enregistrements: number | null; interactions: number | null; engagement: number | null };
type LigneReseau = Compteurs & { reseau: string; precedent: Compteurs | null; abonnes: number | null; abonnesDebut: number | null; variationAbonnes: number | null; vuesDisponibles: boolean };
type Publication = Compteurs & { reseau: string; id: string; date: string; theme: string | null; titre: string; lien: string | null; enLigne?: boolean };
type Cellule = { etat: "ok" | "incomplet" | "absent" | "doublon" | "en_cours" | "en_attente" | "non_suivi"; nombre: number; manquants: string[]; doublons: string[] };
type Alerte = { niveau: "critique" | "attention" | "info"; code: string; reseau?: string; jour?: string; themes?: string[]; jours?: number; date?: string; heures?: number; valeur?: number; permission?: string; detail?: string };
export type DonneesReseaux = {
  periode: { debut: string; fin: string; granularite: string; comparable: boolean };
  mesures: { maj: string | null; premierReleve: string | null; debutSuivi: string | null; aujourdhui: string };
  total: Compteurs & { precedent: Compteurs | null; abonnes: number | null; variationAbonnes: number | null };
  parReseau: LigneReseau[];
  serie: Record<string, number | string | boolean | null>[];
  abonnesSerie: Record<string, number | string | null>[];
  publications: { total: number; page: number; pages: number; tri: string; lignes: Publication[] };
  suivi: { jour: string; reseaux: Record<string, Cellule> }[];
  alertes: Alerte[];
};

const RESEAUX = ["facebook", "instagram", "tiktok", "youtube", "telegram"] as const;
const NOMS: Record<string, string> = { facebook: "Facebook", instagram: "Instagram", tiktok: "TikTok", youtube: "YouTube", telegram: "Telegram" };
// Couleurs fixes par réseau (ordre de la palette validée : bleu, orange, aqua, jaune, magenta).
const COULEURS: Record<string, string> = { facebook: "var(--rs-1)", instagram: "var(--rs-2)", tiktok: "var(--rs-3)", youtube: "var(--rs-4)", telegram: "var(--rs-5)" };
const PALETTE_CSS = `
.rs-root{--rs-1:#257de0;--rs-2:#f47230;--rs-3:#00b894;--rs-4:#f2a600;--rs-5:#ee7fac}
.dark .rs-root{--rs-1:#338ced;--rs-2:#e76624;--rs-3:#00a888;--rs-4:#d28e05;--rs-5:#e24d8b}`;

const TXT = {
  fr: {
    titre: "Réseaux sociaux", intro: "Abonnés, vues et interactions des vidéos quotidiennes sur les 5 réseaux, et contrôle des publications de chaque jour.",
    releve: "Dernier relevé", jamais: "pas encore de relevé", tous: "Tous", reseau: "Réseau", theme: "Thème",
    themes: { sneakers: "Sneakers", vetements: "Vêtements", accessoires: "Accessoires", enfants: "Enfants" } as Record<string, string>,
    alertes: "Alertes", aucuneAlerte: "Aucune alerte : toutes les vidéos attendues sont en ligne.",
    niveaux: { critique: "Critique", attention: "À vérifier", info: "Info" } as Record<string, string>,
    abonnesFin: (n: string) => `${n} au total`, depuisDebut: "depuis le début de la période", horsFbIg: "hors Facebook et Instagram",
    vuesIndispo: "Vues non disponibles sur ce réseau", partageTxt: "partages", commentairesTxt: "commentaires", likesTxt: "j'aime",
    col: { reseau: "Réseau", abonnes: "Abonnés", pubs: "Vidéos", vues: "Vues", likes: "J'aime", comm: "Comm.", partages: "Partages", eng: "Engag.", date: "Publiée le", theme: "Thème", titre: "Vidéo", lien: "Lien" },
    etats: { ok: "Complet", incomplet: "Incomplet", absent: "Rien publié", doublon: "Doublon", en_cours: "En cours", en_attente: "En attente", non_suivi: "Non suivi" } as Record<string, string>,
    manque: "manque", double: "en double", tri: { vues: "Plus vues", likes: "Plus aimées", engagement: "Meilleur engagement", recence: "Plus récentes" } as Record<string, string>,
    page: "Page", precedent: "Précédente", suivant: "Suivante", aucune: "Aucune publication sur cette période.", ouvrir: "Ouvrir", retiree: "retirée",
    historique: "Historique des abonnés en cours de constitution (relevés depuis le 8 décembre 2026).",
    indispo: "Statistiques des réseaux indisponibles pour le moment.",
    alerte: (a: Alerte, jour: (j?: string) => string) => {
      const r = a.reseau ? NOMS[a.reseau] : "";
      const th = (a.themes || []).map((t) => TXT.fr.themes[t] || t).join(", ");
      switch (a.code) {
        case "rien_publie_aujourdhui": return `${r} : aucune vidéo publiée aujourd'hui.`;
        case "publication_manquante": return `${r}, ${jour(a.jour)} : vidéo manquante (${th}).`;
        case "doublon": return `${r}, ${jour(a.jour)} : vidéo publiée en double (${th}).`;
        case "jeton_meta_invalide": return "Le jeton Meta (Facebook + Instagram) n'est plus valide : les publications vont échouer.";
        case "acces_meta_expire": return `L'accès aux données Meta expire dans ${a.jours} jour(s) (${jour(a.date?.slice(0, 10))}) : reconnecter l'application Meta pour le prolonger.`;
        case "compte_inactif": return `Le compte ${r} est déconnecté dans Zernio : les vidéos n'y partent plus.`;
        case "collecte_ancienne": return `Statistiques non mises à jour depuis ${a.heures} h.`;
        case "source_en_erreur": return `Relevé incomplet : ${a.detail}`;
        case "abonnes_en_baisse": return `${r} : ${a.valeur} abonné(s) sur la période.`;
        case "permission_manquante": return `${r} : vues non disponibles (permission « ${a.permission} » absente de l'application Meta).`;
        default: return a.code;
      }
    },
  },
  en: {
    titre: "Social media", intro: "Followers, views and interactions of the daily videos on the 5 networks, and a check of each day's posts.",
    releve: "Latest snapshot", jamais: "no snapshot yet", tous: "All", reseau: "Network", theme: "Theme",
    themes: { sneakers: "Sneakers", vetements: "Clothing", accessoires: "Accessories", enfants: "Kids" } as Record<string, string>,
    alertes: "Alerts", aucuneAlerte: "No alerts: every expected video is online.",
    niveaux: { critique: "Critical", attention: "Check", info: "Info" } as Record<string, string>,
    abonnesFin: (n: string) => `${n} in total`, depuisDebut: "since the start of the period", horsFbIg: "excluding Facebook and Instagram",
    vuesIndispo: "Views unavailable on this network", partageTxt: "shares", commentairesTxt: "comments", likesTxt: "likes",
    col: { reseau: "Network", abonnes: "Followers", pubs: "Videos", vues: "Views", likes: "Likes", comm: "Comm.", partages: "Shares", eng: "Engag.", date: "Published", theme: "Theme", titre: "Video", lien: "Link" },
    etats: { ok: "Complete", incomplet: "Incomplete", absent: "Nothing posted", doublon: "Duplicate", en_cours: "In progress", en_attente: "Pending", non_suivi: "Not tracked" } as Record<string, string>,
    manque: "missing", double: "duplicated", tri: { vues: "Most viewed", likes: "Most liked", engagement: "Best engagement", recence: "Most recent" } as Record<string, string>,
    page: "Page", precedent: "Previous", suivant: "Next", aucune: "No posts in this period.", ouvrir: "Open", retiree: "removed",
    historique: "Follower history is being built (snapshots since 8 December 2026).",
    indispo: "Social media statistics unavailable right now.",
    alerte: (a: Alerte, jour: (j?: string) => string) => {
      const r = a.reseau ? NOMS[a.reseau] : "";
      const th = (a.themes || []).map((t) => TXT.en.themes[t] || t).join(", ");
      switch (a.code) {
        case "rien_publie_aujourdhui": return `${r}: no video posted today.`;
        case "publication_manquante": return `${r}, ${jour(a.jour)}: missing video (${th}).`;
        case "doublon": return `${r}, ${jour(a.jour)}: video posted twice (${th}).`;
        case "jeton_meta_invalide": return "The Meta token (Facebook + Instagram) is no longer valid: posts will fail.";
        case "acces_meta_expire": return `Meta data access expires in ${a.jours} day(s) (${jour(a.date?.slice(0, 10))}): reconnect the Meta app to extend it.`;
        case "compte_inactif": return `The ${r} account is disconnected in Zernio: videos no longer go out there.`;
        case "collecte_ancienne": return `Statistics not updated for ${a.heures} h.`;
        case "source_en_erreur": return `Incomplete snapshot: ${a.detail}`;
        case "abonnes_en_baisse": return `${r}: ${a.valeur} follower(s) over the period.`;
        case "permission_manquante": return `${r}: views unavailable (“${a.permission}” permission missing from the Meta app).`;
        default: return a.code;
      }
    },
  },
};

const IconeNiveau = ({ niveau }: { niveau: string }) =>
  niveau === "critique" ? <AlertOctagon className="w-4 h-4 text-red-700 dark:text-red-400 shrink-0" />
    : niveau === "attention" ? <AlertTriangle className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0" />
    : <Info className="w-4 h-4 text-foreground/40 shrink-0" />;

const CelluleSuivi = ({ c, t }: { c: Cellule; t: typeof TXT.fr }) => {
  const styles: Record<string, string> = {
    ok: "bg-emerald-600/10 text-emerald-800 dark:text-emerald-300",
    incomplet: "bg-amber-500/15 text-amber-900 dark:text-amber-300",
    absent: "bg-red-600/10 text-red-800 dark:text-red-300",
    doublon: "bg-amber-500/15 text-amber-900 dark:text-amber-300",
    en_cours: "bg-foreground/5 text-foreground/60", en_attente: "bg-foreground/5 text-foreground/60", non_suivi: "text-foreground/30",
  };
  const Icone = { ok: Check, incomplet: AlertTriangle, absent: X, doublon: Copy, en_cours: Clock, en_attente: Clock, non_suivi: Minus }[c.etat];
  const detail = [
    c.manquants.length && c.etat !== "absent" && c.etat !== "non_suivi" && c.etat !== "en_attente" ? `${c.manquants.map((m) => t.themes[m]).join(", ")} : ${t.manque}` : "",
    c.doublons.length ? `${c.doublons.map((m) => t.themes[m]).join(", ")} : ${t.double}` : "",
  ].filter(Boolean).join(" · ");
  return (
    <div className={`px-2 py-1.5 text-[10px] leading-tight min-w-[7.5rem] ${styles[c.etat]}`} title={detail || t.etats[c.etat]}>
      <div className="flex items-center gap-1 font-medium"><Icone className="w-3 h-3 shrink-0" strokeWidth={2.5} />{t.etats[c.etat]}{c.etat !== "non_suivi" && <span className="tabular-nums opacity-70">· {c.nombre}/4</span>}</div>
      {detail && <div className="opacity-80 mt-0.5">{detail}</div>}
    </div>
  );
};

export default function SocialSection({ donnees, params, setParams, chargement, erreur }: {
  donnees: DonneesReseaux | null; params: Params; setParams: (m: Params, o?: { garderPage?: boolean }) => void; chargement: boolean; erreur: string | null;
}) {
  const { t: tg, lang, nb, jour, instant, pct } = useAdminT();
  const t = TXT[lang];
  const K = kpiDefs(lang);
  const G = graphesDefs(lang);
  if (erreur && !donnees) return <Indisponible raison={t.indispo} />;
  if (!donnees) return <div className="h-40 border border-foreground/10 animate-pulse" />;

  const d = donnees;
  const choisi = params.rs_reseau || "";
  const ligne = choisi ? d.parReseau.find((x) => x.reseau === choisi)! : null;
  const cur = ligne || d.total;
  const prec = (ligne ? ligne.precedent : d.total.precedent) || null;
  const abonnes = ligne ? ligne.abonnes : d.total.abonnes;
  const varAb = ligne ? ligne.variationAbonnes : d.total.variationAbonnes;
  const vuesOk = ligne ? ligne.vuesDisponibles : true;
  const reseauxVues = RESEAUX.filter((r) => d.parReseau.find((x) => x.reseau === r)?.vuesDisponibles && (!choisi || r === choisi));
  const serie = d.serie.map((s) => ({ ...s, etiquette: jour(s.debut as string), etiquetteLongue: s.debut === s.fin ? jour(s.debut as string, true) : `${jour(s.debut as string)} → ${jour(s.fin as string, true)}` }));
  const abSerie = d.abonnesSerie.map((s) => ({ ...s, etiquette: jour(s.jour as string) }));
  const reseauxAffiches = choisi ? [choisi] : [...RESEAUX];
  const dash = <span className="text-foreground/30">—</span>;
  const num = (v: number | null | undefined) => (v == null ? dash : nb(v));

  // Alertes regroupées par niveau.
  const alertes = d.alertes;

  return (
    <div className={`rs-root ${chargement ? "opacity-60 transition-opacity" : "transition-opacity"}`}>
      <style>{PALETTE_CSS}</style>

      {/* Alertes */}
      <div className="border border-foreground/10 p-4 mb-6">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
          <h3 className="font-display text-[11px] uppercase tracking-[0.18em] text-foreground/70">{t.alertes}</h3>
          <span className="text-[10px] text-foreground/45">{t.releve} : {d.mesures.maj ? instant(d.mesures.maj) : t.jamais}</span>
        </div>
        {alertes.length === 0 ? (
          <p className="text-xs text-emerald-800 dark:text-emerald-300 inline-flex items-center gap-1.5"><Check className="w-4 h-4" /> {t.aucuneAlerte}</p>
        ) : (
          <ul className="space-y-1.5">
            {alertes.map((a, i) => (
              <li key={i} className="flex items-start gap-2 text-xs">
                <IconeNiveau niveau={a.niveau} />
                <span><span className="font-display uppercase tracking-wider text-[9px] text-foreground/50 mr-1.5">{t.niveaux[a.niveau]}</span>{t.alerte(a, (j) => jour(j, true))}</span>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Filtres */}
      <div className="flex flex-wrap items-center gap-1.5 mb-4">
        <span className="font-display text-[10px] uppercase tracking-[0.2em] text-foreground/50 mr-1">{t.reseau}</span>
        <Choix actif={!choisi} onClick={() => setParams({ rs_reseau: "" })}>{t.tous}</Choix>
        {RESEAUX.map((r) => (
          <Choix key={r} actif={choisi === r} onClick={() => setParams({ rs_reseau: r })}>
            <span className="inline-flex items-center gap-1.5"><span className="w-2 h-2 rounded-full" style={{ background: COULEURS[r] }} aria-hidden />{NOMS[r]}</span>
          </Choix>
        ))}
        <span className="font-display text-[10px] uppercase tracking-[0.2em] text-foreground/50 ml-3 mr-1">{t.theme}</span>
        <Choix actif={!params.rs_theme} onClick={() => setParams({ rs_theme: "" })}>{t.tous}</Choix>
        {Object.entries(t.themes).map(([k, v]) => <Choix key={k} actif={params.rs_theme === k} onClick={() => setParams({ rs_theme: k })}>{v}</Choix>)}
      </div>

      {/* KPI */}
      <Grille cols={4}>
        <Carte def={K.rsAbonnes} valeur={abonnes != null ? nb(abonnes) : "—"}
          sous={varAb != null ? `${varAb >= 0 ? "+" : ""}${nb(varAb)} ${t.depuisDebut}` : undefined} />
        <Carte def={K.rsPublications} valeur={nb(cur.publications)}
          evolution={<Evolution actuel={cur.publications} precedent={prec?.publications} comparable={!!prec} />} />
        <Carte def={K.rsVues} valeur={vuesOk ? nb(cur.vues) : "—"} sous={!vuesOk ? t.vuesIndispo : !choisi ? t.horsFbIg : undefined}
          evolution={vuesOk ? <Evolution actuel={cur.vues} precedent={prec?.vues} comparable={!!prec} /> : undefined} />
        <Carte def={K.rsInteractions} valeur={nb(cur.interactions)}
          sous={cur.likes != null ? `${nb(cur.likes)} ${t.likesTxt} · ${nb(cur.commentaires ?? 0)} ${t.commentairesTxt}${cur.partages != null ? ` · ${nb(cur.partages)} ${t.partageTxt}` : ""}` : undefined}
          evolution={<Evolution actuel={cur.interactions} precedent={prec?.interactions} comparable={!!prec} />} />
      </Grille>

      {/* Bilan par réseau (sert aussi de tableau de données des graphiques) */}
      <div className="mt-6">
        <Cadre titre={G.rsTableau.titre} description={G.rsTableau.description}>
          <div className="overflow-x-auto">
            <table className="w-full text-[11px] tabular-nums min-w-[640px]">
              <thead>
                <tr className="text-left font-display uppercase tracking-wider text-[9px] text-foreground/45 border-b border-foreground/10">
                  <th className="py-2 pr-2 font-normal">{t.col.reseau}</th>
                  <th className="py-2 px-2 font-normal text-right">{t.col.abonnes}</th>
                  <th className="py-2 px-2 font-normal text-right">{t.col.pubs}</th>
                  <th className="py-2 px-2 font-normal text-right">{t.col.vues}</th>
                  <th className="py-2 px-2 font-normal text-right">{t.col.likes}</th>
                  <th className="py-2 px-2 font-normal text-right">{t.col.comm}</th>
                  <th className="py-2 px-2 font-normal text-right">{t.col.partages}</th>
                  <th className="py-2 pl-2 font-normal text-right" title={K.rsEngagement.resume}>{t.col.eng}</th>
                </tr>
              </thead>
              <tbody>
                {d.parReseau.filter((x) => !choisi || x.reseau === choisi).map((x) => (
                  <tr key={x.reseau} className="border-b border-foreground/5 cursor-pointer hover:bg-foreground/[0.04]" onClick={() => setParams({ rs_reseau: choisi === x.reseau ? "" : x.reseau })}>
                    <td className="py-2 pr-2"><span className="inline-flex items-center gap-1.5"><span className="w-2 h-2 rounded-full" style={{ background: COULEURS[x.reseau] }} aria-hidden />{NOMS[x.reseau]}</span></td>
                    <td className="py-2 px-2 text-right">{num(x.abonnes)}{x.variationAbonnes ? <span className={`ml-1 text-[10px] ${x.variationAbonnes > 0 ? "text-emerald-700 dark:text-emerald-400" : "text-red-700 dark:text-red-400"}`}>{x.variationAbonnes > 0 ? "+" : ""}{x.variationAbonnes}</span> : null}</td>
                    <td className="py-2 px-2 text-right">{nb(x.publications)}</td>
                    <td className="py-2 px-2 text-right">{num(x.vues)}</td>
                    <td className="py-2 px-2 text-right">{num(x.likes)}</td>
                    <td className="py-2 px-2 text-right">{num(x.commentaires)}</td>
                    <td className="py-2 px-2 text-right">{num(x.partages)}</td>
                    <td className="py-2 pl-2 text-right">{x.engagement != null ? pct(x.engagement) : dash}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Cadre>
      </div>

      {/* Graphiques */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mt-6">
        {reseauxVues.length ? (
          <Graphe titre={G.rsVuesSerie.titre} description={G.rsVuesSerie.description} hauteur={260}>
            <LineChart data={serie} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
              <CartesianGrid vertical={false} stroke="hsl(var(--foreground) / 0.08)" />
              <XAxis dataKey="etiquette" tick={AXE} tickLine={false} axisLine={false} minTickGap={12} />
              <YAxis tick={AXE} tickLine={false} axisLine={false} allowDecimals={false} />
              <Tooltip contentStyle={{ fontSize: 11, background: "hsl(var(--background))", border: "1px solid hsl(var(--foreground) / 0.15)", borderRadius: 0 }}
                labelFormatter={(_, p) => (p?.[0]?.payload as { etiquetteLongue?: string })?.etiquetteLongue || ""} formatter={(v: number, n: string) => [nb(v), NOMS[n] || n]} />
              <Legend formatter={(v: string) => <span className="text-[11px] text-foreground/70">{NOMS[v] || v}</span>} iconType="circle" iconSize={8} />
              {reseauxVues.map((r) => <Line key={r} dataKey={r} name={r} stroke={COULEURS[r]} strokeWidth={2} dot={{ r: 3, strokeWidth: 0, fill: COULEURS[r] }} activeDot={{ r: 5 }} connectNulls={false} isAnimationActive={false} />)}
            </LineChart>
          </Graphe>
        ) : (
          <Cadre titre={G.rsVuesSerie.titre} description={G.rsVuesSerie.description}><Indisponible raison={t.vuesIndispo} /></Cadre>
        )}
        {abSerie.length >= 2 ? (
          <Graphe titre={G.rsAbonnesSerie.titre} description={G.rsAbonnesSerie.description} hauteur={260}>
            <LineChart data={abSerie} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
              <CartesianGrid vertical={false} stroke="hsl(var(--foreground) / 0.08)" />
              <XAxis dataKey="etiquette" tick={AXE} tickLine={false} axisLine={false} minTickGap={12} />
              <YAxis tick={AXE} tickLine={false} axisLine={false} allowDecimals={false} />
              <Tooltip contentStyle={{ fontSize: 11, background: "hsl(var(--background))", border: "1px solid hsl(var(--foreground) / 0.15)", borderRadius: 0 }} formatter={(v: number, n: string) => [nb(v), NOMS[n] || n]} />
              <Legend formatter={(v: string) => <span className="text-[11px] text-foreground/70">{NOMS[v] || v}</span>} iconType="circle" iconSize={8} />
              {reseauxAffiches.map((r) => <Line key={r} dataKey={r} name={r} stroke={COULEURS[r]} strokeWidth={2} dot={{ r: 3, strokeWidth: 0, fill: COULEURS[r] }} isAnimationActive={false} />)}
            </LineChart>
          </Graphe>
        ) : (
          <Cadre titre={G.rsAbonnesSerie.titre} description={G.rsAbonnesSerie.description}>
            <p className="text-xs text-foreground/55">{t.historique}</p>
          </Cadre>
        )}
      </div>

      {/* Suivi des publications */}
      <div className="mt-6">
        <Cadre titre={G.rsSuivi.titre} description={G.rsSuivi.description}>
          <div className="overflow-x-auto">
            <table className="text-[11px] border-separate border-spacing-[2px]">
              <thead>
                <tr className="font-display uppercase tracking-wider text-[9px] text-foreground/45">
                  <th className="text-left font-normal pr-3 pb-1">{lang === "en" ? "Day" : "Jour"}</th>
                  {reseauxAffiches.map((r) => <th key={r} className="text-left font-normal px-1 pb-1"><span className="inline-flex items-center gap-1"><span className="w-2 h-2 rounded-full" style={{ background: COULEURS[r] }} aria-hidden />{NOMS[r]}</span></th>)}
                </tr>
              </thead>
              <tbody>
                {d.suivi.map((l) => (
                  <tr key={l.jour}>
                    <td className="pr-3 py-0.5 whitespace-nowrap text-foreground/70 align-top">{jour(l.jour)}{l.jour === d.mesures.aujourdhui ? " ·" : ""}</td>
                    {reseauxAffiches.map((r) => <td key={r} className="align-top"><CelluleSuivi c={l.reseaux[r]} t={t} /></td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Cadre>
      </div>

      {/* Publications */}
      <div className="mt-6">
        <Cadre titre={G.rsTop.titre} description={G.rsTop.description}
          droite={
            <select value={d.publications.tri} onChange={(e) => setParams({ rs_tri: e.target.value })} aria-label={tg.classerPar}
              className="border border-foreground/15 bg-background px-2 py-1.5 text-[11px] focus:outline-none focus:border-foreground/50">
              {Object.entries(t.tri).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          }>
          {d.publications.lignes.length === 0 ? <p className="text-xs text-foreground/50">{t.aucune}</p> : (
            <div className="overflow-x-auto">
              <table className="w-full text-[11px] tabular-nums min-w-[760px]">
                <thead>
                  <tr className="text-left font-display uppercase tracking-wider text-[9px] text-foreground/45 border-b border-foreground/10">
                    <th className="py-2 pr-2 font-normal">{t.col.date}</th>
                    <th className="py-2 px-2 font-normal">{t.col.reseau}</th>
                    <th className="py-2 px-2 font-normal">{t.col.theme}</th>
                    <th className="py-2 px-2 font-normal text-right">{t.col.vues}</th>
                    <th className="py-2 px-2 font-normal text-right">{t.col.likes}</th>
                    <th className="py-2 px-2 font-normal text-right">{t.col.comm}</th>
                    <th className="py-2 px-2 font-normal text-right">{t.col.partages}</th>
                    <th className="py-2 px-2 font-normal text-right">{t.col.eng}</th>
                    <th className="py-2 pl-2 font-normal">{t.col.lien}</th>
                  </tr>
                </thead>
                <tbody>
                  {d.publications.lignes.map((p) => (
                    <tr key={`${p.reseau}-${p.id}`} className="border-b border-foreground/5">
                      <td className="py-2 pr-2 whitespace-nowrap">{instant(p.date)}</td>
                      <td className="py-2 px-2 whitespace-nowrap"><span className="inline-flex items-center gap-1.5"><span className="w-2 h-2 rounded-full" style={{ background: COULEURS[p.reseau] }} aria-hidden />{NOMS[p.reseau]}</span></td>
                      <td className="py-2 px-2 whitespace-nowrap">{p.theme ? t.themes[p.theme] : "—"}{p.enLigne === false && <span className="ml-1 text-[10px] text-foreground/40">({t.retiree})</span>}</td>
                      <td className="py-2 px-2 text-right font-medium">{num(p.vues)}</td>
                      <td className="py-2 px-2 text-right">{num(p.likes)}</td>
                      <td className="py-2 px-2 text-right">{num(p.commentaires)}</td>
                      <td className="py-2 px-2 text-right">{num(p.partages)}</td>
                      <td className="py-2 px-2 text-right">{p.engagement != null ? pct(p.engagement) : dash}</td>
                      <td className="py-2 pl-2">{p.lien ? <a href={p.lien} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 underline decoration-foreground/30 hover:decoration-foreground">{t.ouvrir}<ExternalLink className="w-3 h-3" /></a> : dash}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {d.publications.pages > 1 && (
            <nav className="flex items-center justify-between gap-2 mt-4 text-[11px]">
              <button disabled={d.publications.page <= 1} onClick={() => setParams({ rs_page: String(d.publications.page - 1) }, { garderPage: true })} className="border border-foreground/15 px-3 py-1.5 disabled:opacity-30">{t.precedent}</button>
              <span className="text-foreground/60 tabular-nums">{t.page} {d.publications.page} / {d.publications.pages} · {nb(d.publications.total)}</span>
              <button disabled={d.publications.page >= d.publications.pages} onClick={() => setParams({ rs_page: String(d.publications.page + 1) }, { garderPage: true })} className="border border-foreground/15 px-3 py-1.5 disabled:opacity-30">{t.suivant}</button>
            </nav>
          )}
        </Cadre>
      </div>
    </div>
  );
}
