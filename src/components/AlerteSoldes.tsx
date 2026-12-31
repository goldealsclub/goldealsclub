import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, BellRing, Check, ChevronDown, Loader2 } from "lucide-react";
import { suivreOffresMoment } from "@/lib/offres-moment";
import { trackEvent } from "@/lib/track-event";
import { sourceVisite } from "@/lib/track-click";
import { metaLead } from "@/lib/meta-pixel";
import { mesTaillesEnregistrees } from "@/lib/sizes";
import { libellePointure } from "@/lib/pointures.js";
import { FIN_INSCRIPTION_SOLDES, OUVERTURE_SOLDES, GENRES, MARQUES_ALERTE, POINTURES, TAILLES } from "@/lib/alerte-soldes.js";

/**
 * L'alerte soldes est-elle ouverte (service d'e-mails branché et inscriptions pas encore closes) ?
 * La réponse est gardée pour la visite (sessionStorage) : sur les pages suivantes, le bon bouton
 * s'affiche dès le premier rendu, sans passer par un autre bouton.
 */
const CLE_ETAT = "gdc:alerte-soldes";
export function etatAlerteConnu(): boolean | null {
  if (typeof window === "undefined") return null;
  if (Date.now() >= FIN_INSCRIPTION_SOLDES) return false;
  try { const v = sessionStorage.getItem(CLE_ETAT); return v === "1" ? true : v === "0" ? false : null; } catch { return null; }
}
let etatCache: Promise<boolean> | null = null;
export const alerteOuverte = () =>
  (etatCache ??= (Date.now() >= FIN_INSCRIPTION_SOLDES ? Promise.resolve(false) : fetch("/api/alerte-soldes")
    .then((r) => (r.ok ? r.json() : {}))
    .then((j: { actif?: boolean; ouvert?: boolean }) => !!(j.actif && j.ouvert))
    .catch(() => false))
    .then((ok) => { try { sessionStorage.setItem(CLE_ETAT, ok ? "1" : "0"); } catch { /* rien */ } return ok; }));
/** Ce navigateur a déjà activé l'alerte : la devanture met alors les offres du moment en avant. */
const CLE_ACTIVEE = "gdc:alerte-activee";
export const EVT_ALERTE_ACTIVEE = "gdc:alerte-activee";
export function alerteDejaActivee(): boolean {
  try { return localStorage.getItem(CLE_ACTIVEE) === "1"; } catch { return false; }
}
function marquerAlerteActivee() {
  try { localStorage.setItem(CLE_ACTIVEE, "1"); } catch { /* rien */ }
  window.dispatchEvent(new CustomEvent(EVT_ALERTE_ACTIVEE));
}

/** Inscriptions closes pendant la visite (réponse 410) : tous les formulaires de la page se ferment. */
export const EVT_ALERTE_FERMEE = "gdc:alerte-fermee";
function fermerAlerte() {
  etatCache = Promise.resolve(false);
  try { sessionStorage.setItem(CLE_ETAT, "0"); } catch { /* rien */ }
  window.dispatchEvent(new CustomEvent(EVT_ALERTE_FERMEE));
}

const ROUGE = "bg-[#B3302A] hover:bg-[#9E2822] text-white";
const puce = (actif: boolean) =>
  `min-h-[40px] text-[11px] font-display uppercase tracking-wider px-3 py-2 border transition-colors ${
    actif ? "bg-foreground text-background border-foreground" : "border-foreground/25 text-foreground/80 hover:border-foreground/60 hover:text-foreground"
  }`;
const champ = "w-full min-h-[44px] px-3 py-2 text-base font-body border border-foreground/25 bg-background outline-none focus:border-foreground focus-visible:ring-2 focus-visible:ring-foreground/30";

type Etat = "repos" | "envoi" | "ok" | "erreur";
type Erreur = "email" | "ferme" | "service" | null;

/** Récapitulatif lisible des choix (confirmation). */
function recapitulatif(genre: string, pointure: string, taille: string, marques: string[]) {
  const morceaux: string[] = [];
  if (genre !== "tous") morceaux.push(genre === "homme" ? "Homme" : "Femme");
  if (pointure) morceaux.push(`pointure ${libellePointure(Number(pointure))}`);
  if (taille) morceaux.push(`taille ${taille}`);
  if (marques.length) morceaux.push(marques.join(", "));
  return morceaux.join(" · ");
}

/**
 * « Alerte soldes » : un e-mail le matin du 6 janvier avec les meilleures offres (envoi :
 * api/alerte-soldes.js). Inscription en un geste (e-mail seul) ; la personnalisation (genre,
 * pointure, taille, marques) est facultative et repliée par défaut.
 * Masqué si Brevo n'est pas installé ou une fois les inscriptions closes.
 */
const AlerteSoldes = ({ source, className = "", replie = false }: { source: string; className?: string; replie?: boolean }) => {
  const [ouvert, setOuvert] = useState(!replie);
  const [visible, setVisible] = useState<boolean | null>(() => etatAlerteConnu());
  const [perso, setPerso] = useState(false);
  const [genre, setGenre] = useState("tous");
  const [pointure, setPointure] = useState("");
  const [taille, setTaille] = useState("");
  const [marques, setMarques] = useState<string[]>([]);
  const [email, setEmail] = useState("");
  const [hebdo, setHebdo] = useState(false);
  const [piege, setPiege] = useState("");
  const [etat, setEtat] = useState<Etat>("repos");
  const [erreur, setErreur] = useState<Erreur>(null);
  const [apresOuverture, setApresOuverture] = useState(false);
  const enVol = useRef(false);
  const vu = useRef(false);
  const confirmation = useRef<HTMLDivElement>(null);
  const formulaire = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (Date.now() >= FIN_INSCRIPTION_SOLDES) return;
    let actif = true;
    alerteOuverte().then((v) => actif && setVisible(v));
    // Tailles déjà choisies dans le filtre « Mes tailles » : pré-remplies.
    for (const t of mesTaillesEnregistrees()) {
      if (t.startsWith("p:") && POINTURES.includes(t.slice(2))) setPointure((v) => v || t.slice(2));
      if (t.startsWith("t:") && TAILLES.includes(t.slice(2))) setTaille((v) => v || t.slice(2));
    }
    const fermer = () => setVisible(false);
    window.addEventListener(EVT_ALERTE_FERMEE, fermer);
    return () => { actif = false; window.removeEventListener(EVT_ALERTE_FERMEE, fermer); };
  }, []);

  // Formulaire réellement vu (≥ 50 % à l'écran) : « ouverture du formulaire », une fois par affichage.
  useEffect(() => {
    const f = formulaire.current;
    if (!f || vu.current || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver((e) => {
      if (e.some((x) => x.isIntersecting) && !vu.current) { vu.current = true; trackEvent("alerte_formulaire", { metadata: { emplacement: source, src: sourceVisite() || null } }); io.disconnect(); }
    }, { threshold: 0.5 });
    io.observe(f);
    return () => io.disconnect();
  });

  // Après une inscription réussie : la confirmation reçoit le focus (lecteurs d'écran) et reste à l'écran.
  useEffect(() => {
    if (etat !== "ok" || !confirmation.current) return;
    confirmation.current.focus({ preventScroll: true });
    const r = confirmation.current.getBoundingClientRect();
    if (r.top < 0 || r.top > window.innerHeight * 0.6) confirmation.current.scrollIntoView({ block: "center", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }, [etat]);

  // vérification en cours : place réservée (pas de saut de la page quand le formulaire arrive)
  if (visible === null) return replie ? null : <div className={`border border-foreground/10 bg-foreground/[0.02] min-h-[330px] md:min-h-[300px] mb-10 animate-pulse ${className}`} aria-busy="true" />;
  if (!visible) return null;

  // Inscription après 8 h le 6 janvier : textes adaptés (l'e-mail part le jour même, au prochain envoi).
  const soldesOuvertes = Date.now() >= OUVERTURE_SOLDES;
  const basculer = (m: string) => setMarques((l) => (l.includes(m) ? l.filter((x) => x !== m) : [...l, m]));
  const recap = recapitulatif(genre, pointure, taille, marques);

  const envoyer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (enVol.current) return; // double clic / double appui : un seul envoi
    enVol.current = true;
    setEtat("envoi"); setErreur(null);
    try {
      const r = await fetch("/api/alerte-soldes", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email, genre, pointure, taille, marques, hebdo, source, site: piege }),
      });
      const j = await r.json().catch(() => ({}));
      if (r.status === 410) { setErreur("ferme"); setEtat("erreur"); trackEvent("alerte_erreur", { metadata: { emplacement: source, code: 410, src: sourceVisite() || null } }); window.setTimeout(fermerAlerte, 6000); return; }
      if (r.status === 400) { setErreur("email"); setEtat("erreur"); trackEvent("alerte_erreur", { metadata: { emplacement: source, code: 400, src: sourceVisite() || null } }); return; }
      // Réussite seulement si le serveur confirme l'enregistrement (jamais sur une simple réponse vide).
      if (!r.ok || j?.ok !== true) throw new Error(String(r.status));
      setApresOuverture(!!j.apresOuverture || Date.now() >= OUVERTURE_SOLDES);
      setEtat("ok");
      marquerAlerteActivee();
      // inscription à l'alerte : comptée à part, avec la source de la visite (pub_instagram, google…)
      trackEvent("alerte_inscription", { metadata: { emplacement: source, src: sourceVisite() || null, perso: !!recap } });
      // Pixel Meta (seulement avec l'accord « publicité ») : conversion « Lead », sans adresse e-mail.
      metaLead(source);
    } catch (err) {
      setErreur("service"); setEtat("erreur");
      trackEvent("alerte_erreur", { metadata: { emplacement: source, code: Number(String(err instanceof Error ? err.message : "")) || 0, src: sourceVisite() || null } });
    } finally {
      enVol.current = false;
    }
  };

  // Version repliée (fiche produit) : une ligne et un bouton, le formulaire s'ouvre au clic.
  if (!ouvert) {
    return (
      <div className={`border border-foreground/20 bg-foreground/[0.03] px-4 py-4 mb-6 flex items-start gap-3 ${className}`}>
        <BellRing className="w-5 h-5 shrink-0 mt-0.5" strokeWidth={1.5} aria-hidden="true" />
        <div className="flex-1 min-w-0">
          <p className="font-display text-xs uppercase tracking-widest mb-1">Alerte soldes · 6 janvier</p>
          <p className="text-sm font-body text-foreground/80 leading-snug mb-3">
            Pas tout à fait ce qu'il vous faut ? Recevez le 6 janvier notre sélection des meilleures offres des soldes, après vérification des prix. Gratuit, un seul e-mail.
          </p>
          <button type="button" onClick={() => { setOuvert(true); trackEvent("alerte_cta", { metadata: { emplacement: source, src: sourceVisite() || null } }); }}
            className={`min-h-[44px] px-4 py-2.5 text-[11px] font-display uppercase tracking-widest transition-colors ${ROUGE}`}>
            Activer mon alerte soldes
          </button>
        </div>
      </div>
    );
  }

  if (etat === "ok") {
    return (
      <div ref={confirmation} tabIndex={-1} role="status" aria-live="polite"
        className={`alerte-confirmation relative overflow-hidden border-2 border-[#B3302A] bg-[#F3EBD8] text-[#1E1A16] px-5 py-6 mb-10 outline-none ${className}`}>
        <span className="alerte-tampon inline-block mb-3 sm:mb-0 sm:absolute sm:right-5 sm:top-4 border-[3px] border-double border-[#B3302A] text-[#B3302A] px-2.5 py-1 font-display text-[11px] sm:text-xs uppercase tracking-[0.18em]" aria-hidden="true">Alerte activée</span>
        <div className="flex items-start gap-3 sm:pr-40">
          <span className="alerte-coche shrink-0 w-9 h-9 rounded-full bg-[#B3302A] text-white flex items-center justify-center" aria-hidden="true"><Check className="w-5 h-5" strokeWidth={3} /></span>
          <div>
            <p className="font-display text-lg sm:text-xl uppercase tracking-wide leading-tight">Votre alerte est activée&nbsp;!</p>
            <p className="text-sm font-body mt-2 leading-relaxed">
              {apresOuverture
                ? "Votre sélection des meilleures offres vous sera envoyée aujourd'hui, avec le prochain envoi, une fois les prix des soldes vérifiés."
                : "Rendez-vous mercredi 6 janvier : nous vous enverrons notre sélection des meilleures offres dès que les prix des soldes auront été vérifiés, en principe dans la matinée."}
            </p>
          </div>
        </div>
        <p className="text-sm font-body mt-4"><strong>Votre sélection :</strong> {recap || "les meilleures offres de nos boutiques partenaires, toutes tailles"}.</p>
        {hebdo && <p className="text-sm font-body mt-1">Vous recevrez aussi la newsletter du vendredi.</p>}
        <p className="text-sm font-body mt-1 text-[#1E1A16]/80">Pensez à vérifier vos courriers indésirables (spam) le jour J.</p>
        <Link to="/category/all" onClick={() => suivreOffresMoment("confirmation_alerte")} className="group inline-flex items-center justify-center gap-2 min-h-[48px] mt-5 px-5 bg-[#F3EBD8] border-2 border-[#D9A53F] shadow-[3px_3px_0_#1E1A16] font-display text-[11px] uppercase tracking-widest hover:bg-[#fbf4e4] transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B3302A]">
          Découvrir les offres du moment <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1 motion-reduce:transition-none" aria-hidden="true" />
        </Link>
      </div>
    );
  }

  const messageErreur = erreur === "email" ? "Cette adresse e-mail ne semble pas valide : vérifiez-la puis réessayez."
    : erreur === "ferme" ? "Les inscriptions à l'alerte sont closes : les soldes ont commencé, les offres sont en ligne."
    : erreur === "service" ? "L'inscription n'a pas pu être enregistrée (problème passager). Vos informations sont conservées : réessayez dans un instant."
    : "";

  return (
    <form ref={formulaire} onSubmit={envoyer} noValidate={false} aria-labelledby={`alerte-titre-${source}`}
      className={`border border-foreground/20 bg-foreground/[0.03] px-4 pt-4 pb-5 sm:px-6 sm:py-6 mb-10 ${className}`}>
      <div className="flex items-start gap-3">
        <BellRing className="hidden sm:block w-5 h-5 shrink-0 mt-1 text-[#B3302A]" strokeWidth={1.75} aria-hidden="true" />
        <div className="min-w-0">
          <h2 id={`alerte-titre-${source}`} className="font-display text-[15px] sm:text-lg uppercase tracking-wide leading-snug">{soldesOuvertes ? "Recevez votre sélection des soldes par e-mail" : "Recevez les meilleures offres des soldes par e-mail"}</h2>
          <p className="font-display text-[11px] sm:text-xs uppercase tracking-[0.12em] sm:tracking-[0.16em] text-[#B3302A] dark:text-[#E0786F] mt-1">Vos boutiques préférées. Une seule adresse.</p>
        </div>
      </div>
      <p className="text-sm font-body text-foreground/85 leading-snug mt-2.5 max-w-xl">
        {soldesOuvertes
          ? "Les soldes sont ouverts : recevez aujourd'hui notre sélection des meilleures offres de nos boutiques partenaires, après vérification des prix. Inscriptions jusqu'à 12 h."
          : "Le mercredi 6 janvier dans la matinée, recevez notre sélection des meilleures offres de nos boutiques partenaires, après vérification des prix."}
      </p>
      <p className="text-[11px] sm:text-xs font-display uppercase tracking-[0.06em] sm:tracking-wider text-foreground/80 mt-1.5">Gratuit • Un seul e-mail • Sans engagement</p>

      {/* Écran très court (iPhone SE…) : bouton juste sous l'e-mail, personnalisation ensuite (ordre visuel seulement) */}
      <div className="mt-3 sm:mt-4 max-w-md flex flex-col">
        <label htmlFor={`alerte-email-${source}`} className="block text-sm font-body text-foreground mb-1">Votre adresse e-mail</label>
        <input
          id={`alerte-email-${source}`}
          name="email"
          type="email"
          required
          autoComplete="email"
          inputMode="email"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="send"
          placeholder="prenom@exemple.fr"
          value={email}
          onChange={(e) => { setEmail(e.target.value); if (erreur === "email") setErreur(null); }}
          aria-invalid={erreur === "email"}
          aria-describedby={erreur ? `alerte-erreur-${source}` : undefined}
          className={`${champ} min-h-[48px] ${erreur === "email" ? "border-[#B3302A]" : ""}`}
        />
        <input type="text" name="site" tabIndex={-1} autoComplete="off" value={piege} onChange={(e) => setPiege(e.target.value)} className="hidden" aria-hidden="true" />

        {/* Personnalisation facultative, repliée par défaut */}
        <div className="mt-2.5 border-t border-b border-foreground/15 [@media(max-height:600px)]:order-1">
          <button type="button" onClick={() => { setPerso((v) => !v); if (!perso) trackEvent("alerte_personnaliser", { metadata: { emplacement: source } }); }}
            aria-expanded={perso} aria-controls={`alerte-perso-${source}`}
            className="w-full min-h-[44px] flex items-center justify-between gap-3 py-1.5 text-left">
            <span>
              <span className="block font-display text-xs uppercase tracking-wider">Personnaliser ma sélection</span>
              <span className="block text-xs font-body text-foreground/80 mt-0.5">{recap && !perso ? recap : "Tailles, pointures et marques préférées — facultatif"}</span>
            </span>
            <ChevronDown className={`w-4 h-4 shrink-0 transition-transform motion-reduce:transition-none ${perso ? "rotate-180" : ""}`} aria-hidden="true" />
          </button>
          {perso && (
            <div id={`alerte-perso-${source}`} className="pb-4 pt-1 space-y-3">
              <div className="flex flex-wrap gap-2" role="group" aria-label="Rayon">
                {GENRES.map((g) => (
                  <button key={g.id} type="button" onClick={() => setGenre(g.id)} className={puce(genre === g.id)} aria-pressed={genre === g.id}>{g.libelle}</button>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-2">
                <select value={pointure} onChange={(e) => setPointure(e.target.value)} className={champ} aria-label="Pointure">
                  <option value="">Pointure</option>
                  {POINTURES.map((p) => <option key={p} value={p}>{libellePointure(Number(p))}</option>)}
                </select>
                <select value={taille} onChange={(e) => setTaille(e.target.value)} className={champ} aria-label="Taille de vêtements">
                  <option value="">Taille</option>
                  {TAILLES.map((t) => <option key={t} value={t}>{t}</option>)}
                </select>
              </div>
              <div>
                <p className="text-xs font-display uppercase tracking-wider text-foreground/80 mb-2">Marques préférées</p>
                <div className="flex flex-wrap gap-1.5" role="group" aria-label="Marques préférées">
                  {MARQUES_ALERTE.map((m) => (
                    <button key={m} type="button" onClick={() => basculer(m)} className={puce(marques.includes(m))} aria-pressed={marques.includes(m)}>{m}</button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>

        <button
          type="submit"
          disabled={etat === "envoi"}
          aria-busy={etat === "envoi"}
          className={`alerte-bouton relative w-full min-h-[52px] mt-3 px-3 py-3 font-display text-[13px] max-[359px]:text-[12px] max-[359px]:tracking-[0.02em] sm:text-sm tracking-[0.06em] sm:tracking-[0.12em] uppercase text-center whitespace-nowrap shadow-[3px_3px_0_#1E1A16] active:translate-x-[2px] active:translate-y-[2px] active:shadow-[1px_1px_0_#1E1A16] transition-[transform,box-shadow,background-color] motion-reduce:transition-none disabled:cursor-wait disabled:opacity-90 ${ROUGE}`}
        >
          {etat === "envoi"
            ? <span className="inline-flex items-center justify-center gap-2"><Loader2 className="w-4 h-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />Activation en cours…</span>
            : <span className="inline-flex items-center justify-center gap-2"><span aria-hidden="true">🔔</span>Activer mon alerte soldes</span>}
        </button>
        {messageErreur && (
          <p id={`alerte-erreur-${source}`} role="alert" className="mt-3 text-sm font-body text-[#9E2822] dark:text-[#F0A39C] border-l-2 border-current pl-3">
            {messageErreur}
            {erreur === "ferme" && <> <Link to="/soldes" className="underline underline-offset-2 font-medium">Découvrir les soldes</Link></>}
          </p>
        )}

        <label className="[@media(max-height:600px)]:order-2 flex items-start gap-2.5 mt-4 text-sm font-body text-foreground/85 cursor-pointer min-h-[44px]">
          <input type="checkbox" checked={hebdo} onChange={(e) => setHebdo(e.target.checked)} className="mt-1 w-4 h-4 shrink-0 accent-[#B3302A]" />
          <span>Recevoir aussi la newsletter du vendredi (les 10 meilleurs bons plans de la semaine) — facultatif</span>
        </label>
        <p className="[@media(max-height:600px)]:order-2 text-xs font-body text-foreground/80 mt-1">
          Achat directement chez la boutique partenaire, sans surcoût · désinscription en un clic ·{" "}
          <Link to="/privacy" className="underline underline-offset-2">Confidentialité</Link>
        </p>
      </div>
    </form>
  );
};

export default AlerteSoldes;
