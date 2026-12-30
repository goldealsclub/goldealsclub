import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { BellRing } from "lucide-react";
import { trackEvent } from "@/lib/track-event";
import { sourceVisite } from "@/lib/track-click";
import { mesTaillesEnregistrees } from "@/lib/sizes";
import { libellePointure } from "@/lib/pointures.js";
import { FIN_INSCRIPTION_SOLDES, GENRES, MARQUES_ALERTE, POINTURES, TAILLES } from "@/lib/alerte-soldes.js";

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

const puce = (actif: boolean) =>
  `text-[10px] font-display uppercase tracking-wider px-3 py-2 border transition-colors ${
    actif ? "bg-primary text-primary-foreground border-primary" : "border-foreground/15 text-foreground/60 hover:border-foreground/40 hover:text-foreground"
  }`;
const champ = "w-full px-3 py-2 text-base sm:text-xs font-body border border-foreground/15 bg-transparent outline-none focus:border-foreground/40";

/**
 * « Alerte soldes » : un e-mail le matin du 6 janvier avec les meilleures promos dans la
 * taille, le genre et les marques du visiteur (envoi : api/alerte-soldes.js). Transforme un
 * visiteur venu d'une vidéo ou d'une pub en contact qui reviendra le jour des soldes.
 * Masqué si Brevo n'est pas installé ou une fois l'e-mail parti.
 */
const AlerteSoldes = ({ source, className = "", replie = false }: { source: string; className?: string; replie?: boolean }) => {
  const [ouvert, setOuvert] = useState(!replie);
  const [visible, setVisible] = useState<boolean | null>(() => etatAlerteConnu());
  const [genre, setGenre] = useState("tous");
  const [pointure, setPointure] = useState("");
  const [taille, setTaille] = useState("");
  const [marques, setMarques] = useState<string[]>([]);
  const [email, setEmail] = useState("");
  const [hebdo, setHebdo] = useState(false);
  const [piege, setPiege] = useState("");
  const [etat, setEtat] = useState<"repos" | "envoi" | "ok" | "erreur">("repos");

  useEffect(() => {
    if (Date.now() >= FIN_INSCRIPTION_SOLDES) return;
    alerteOuverte().then(setVisible);
    // Tailles déjà choisies dans le filtre « Mes tailles » : pré-remplies.
    for (const t of mesTaillesEnregistrees()) {
      if (t.startsWith("p:") && POINTURES.includes(t.slice(2))) setPointure((v) => v || t.slice(2));
      if (t.startsWith("t:") && TAILLES.includes(t.slice(2))) setTaille((v) => v || t.slice(2));
    }
  }, []);
  // vérification en cours : place réservée (pas de saut de la page quand le formulaire arrive)
  if (visible === null) return replie ? null : <div className={`border border-foreground/10 bg-foreground/[0.02] min-h-[380px] md:min-h-[300px] mb-10 animate-pulse ${className}`} aria-busy="true" />;
  if (!visible) return null;

  const basculer = (m: string) => setMarques((l) => (l.includes(m) ? l.filter((x) => x !== m) : [...l, m]));

  const envoyer = async (e: React.FormEvent) => {
    e.preventDefault();
    setEtat("envoi");
    try {
      const r = await fetch("/api/alerte-soldes", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email, genre, pointure, taille, marques, hebdo, source, site: piege }),
      });
      if (!r.ok) throw new Error(String(r.status));
      setEtat("ok");
      // inscription à l'alerte : comptée à part, avec la source de la visite (pub_instagram, google…)
      trackEvent("alerte_inscription", { metadata: { emplacement: source, src: sourceVisite() || null } });
    } catch {
      setEtat("erreur");
    }
  };

  // Version repliée (fiche produit) : une ligne et un bouton, le formulaire s'ouvre au clic.
  if (!ouvert) {
    return (
      <div className={`border border-foreground/15 bg-foreground/[0.03] px-4 py-4 mb-6 flex items-start gap-3 ${className}`}>
        <BellRing className="w-5 h-5 shrink-0 mt-0.5" strokeWidth={1.5} />
        <div className="flex-1 min-w-0">
          <p className="font-display text-xs uppercase tracking-widest mb-1">Alerte soldes · 6 janvier</p>
          <p className="text-xs font-body text-foreground/60 leading-snug mb-3">
            Pas tout à fait ce qu'il vous faut ? Recevez le matin des soldes les meilleures promos dans votre taille et vos marques. Gratuit, un seul e-mail.
          </p>
          <button type="button" onClick={() => setOuvert(true)}
            className="px-4 py-2.5 text-[10px] font-display uppercase tracking-widest bg-primary text-primary-foreground hover:bg-foreground/80 transition-colors">
            Activer l'alerte soldes
          </button>
        </div>
      </div>
    );
  }

  if (etat === "ok") {
    return (
      <div className={`border border-primary px-4 py-5 mb-10 flex items-start gap-3 ${className}`}>
        <BellRing className="w-5 h-5 shrink-0 mt-0.5" strokeWidth={1.5} />
        <div>
          <p className="font-display text-xs uppercase tracking-widest mb-1">Alerte soldes activée</p>
          <p className="text-xs font-body text-foreground/70">C'est noté : le mercredi 6 janvier au matin, vous recevrez un seul e-mail avec les meilleures offres des soldes dans votre taille et vos marques. Pensez à vérifier vos courriers indésirables.</p>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={envoyer} className={`border border-foreground/15 bg-foreground/[0.03] px-4 py-5 mb-10 ${className}`}>
      <div className="flex items-start gap-3 mb-4">
        <BellRing className="w-5 h-5 shrink-0 mt-0.5" strokeWidth={1.5} />
        <div>
          <p className="font-display text-xs uppercase tracking-widest mb-1">Alerte soldes · 6 janvier</p>
          <p className="text-xs font-body text-foreground/60 leading-snug max-w-xl">
            Les soldes d'hiver ouvrent le 6 janvier à 8 h. Recevez ce matin-là, par e-mail, les meilleures promos dans votre taille
            et vos marques, vérifiées chez nos boutiques partenaires. Gratuit, un seul e-mail.
          </p>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-[auto_1fr] md:items-start">
        <div className="flex flex-wrap gap-2">
          {GENRES.map((g) => (
            <button key={g.id} type="button" onClick={() => setGenre(g.id)} className={puce(genre === g.id)} aria-pressed={genre === g.id}>
              {g.libelle}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-2 max-w-sm">
          <select value={pointure} onChange={(e) => setPointure(e.target.value)} className={champ} aria-label="Pointure">
            <option value="">Pointure</option>
            {POINTURES.map((p) => <option key={p} value={p}>{libellePointure(Number(p))}</option>)}
          </select>
          <select value={taille} onChange={(e) => setTaille(e.target.value)} className={champ} aria-label="Taille de vêtements">
            <option value="">Taille vêtements</option>
            {TAILLES.map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
        </div>
      </div>

      <p className="text-[10px] font-display uppercase tracking-widest text-foreground/50 mt-5 mb-2">Vos marques (facultatif)</p>
      <div className="flex flex-wrap gap-1.5">
        {MARQUES_ALERTE.map((m) => (
          <button key={m} type="button" onClick={() => basculer(m)} className={puce(marques.includes(m))} aria-pressed={marques.includes(m)}>
            {m}
          </button>
        ))}
      </div>

      <div className="flex gap-2 mt-5 max-w-md">
        <input
          type="email"
          required
          autoComplete="email"
          inputMode="email"
          placeholder="votre@email.fr"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          aria-label="Adresse e-mail"
          className={`${champ} flex-1 min-w-0`}
        />
        <input type="text" tabIndex={-1} autoComplete="off" value={piege} onChange={(e) => setPiege(e.target.value)} className="hidden" aria-hidden="true" />
        <button
          type="submit"
          disabled={etat === "envoi"}
          className="px-4 py-2 text-[10px] font-display uppercase tracking-widest bg-primary text-primary-foreground hover:bg-foreground/80 transition-colors disabled:opacity-50 whitespace-nowrap"
        >
          {etat === "envoi" ? "…" : "Activer l'alerte"}
        </button>
      </div>
      <label className="flex items-center gap-2 mt-3 text-[11px] font-body text-foreground/60 cursor-pointer">
        <input type="checkbox" checked={hebdo} onChange={(e) => setHebdo(e.target.checked)} className="accent-current" />
        Recevoir aussi la newsletter du vendredi (les 10 meilleurs bons plans), facultatif
      </label>
      <p className="text-[10px] font-body text-foreground/40 mt-2">
        {etat === "erreur" ? "Inscription impossible pour le moment, réessayez dans quelques minutes. " : ""}
        Désinscription en un clic.{" "}
        <Link to="/privacy" className="underline underline-offset-2">Confidentialité</Link>
      </p>
    </form>
  );
};

export default AlerteSoldes;
