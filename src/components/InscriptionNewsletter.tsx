import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Mail } from "lucide-react";
import { trackEvent } from "@/lib/track-event";

let actifCache: Promise<boolean> | null = null;
const newsletterActive = () =>
  (actifCache ??= fetch("/api/newsletter").then((r) => (r.ok ? r.json() : { actif: false })).then((j) => !!j.actif).catch(() => false));

/**
 * Newsletter hebdomadaire (Brevo) : « les 10 meilleurs bons plans de la semaine », le vendredi.
 * N'apparaît que lorsque la clé Brevo est installée sur Vercel (GET /api/newsletter).
 *  - clair  : sur fond clair (pages, encart d'alertes)
 *  - footer : pied de page (fond foncé)
 */
const InscriptionNewsletter = ({ variant, source }: { variant: "clair" | "footer"; source: string }) => {
  const [actif, setActif] = useState(false);
  const [email, setEmail] = useState("");
  const [piege, setPiege] = useState("");
  const [etat, setEtat] = useState<"repos" | "envoi" | "ok" | "erreur">("repos");

  useEffect(() => { newsletterActive().then(setActif); }, []);
  if (!actif) return null;

  const envoyer = async (e: React.FormEvent) => {
    e.preventDefault();
    setEtat("envoi");
    try {
      const r = await fetch("/api/newsletter", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email, source, site: piege }),
      });
      if (!r.ok) throw new Error(String(r.status));
      setEtat("ok");
      trackEvent("social_follow", { metadata: { reseau: "newsletter", emplacement: source } });
    } catch {
      setEtat("erreur");
    }
  };

  const fonce = variant === "footer";
  if (etat === "ok") {
    return <p className={`text-xs font-body ${fonce ? "text-background/70" : "text-foreground/70"} mt-3`}>C'est noté : premier e-mail vendredi matin.</p>;
  }

  return (
    <form onSubmit={envoyer} className="mt-3">
      <label className={`flex items-center gap-1.5 text-[10px] font-display uppercase tracking-widest mb-2 ${fonce ? "text-background/40" : "text-foreground/60"}`}>
        <Mail className="w-3.5 h-3.5" strokeWidth={1.5} />
        Ou par e-mail, chaque vendredi
      </label>
      <div className="flex gap-2">
        <input
          type="email"
          required
          autoComplete="email"
          inputMode="email"
          placeholder="ton@email.fr"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          aria-label="Adresse e-mail"
          className={`flex-1 min-w-0 px-3 py-2 text-base sm:text-xs font-body border bg-transparent outline-none ${
            fonce ? "border-background/20 text-background placeholder:text-background/30 focus:border-background/50" : "border-foreground/15 focus:border-foreground/40"
          }`}
        />
        <input type="text" tabIndex={-1} autoComplete="off" value={piege} onChange={(e) => setPiege(e.target.value)} className="hidden" aria-hidden="true" />
        <button
          type="submit"
          disabled={etat === "envoi"}
          className={`px-4 py-2 text-[10px] font-display uppercase tracking-widest transition-colors disabled:opacity-50 ${
            fonce ? "bg-background text-foreground hover:bg-background/90" : "bg-primary text-primary-foreground hover:bg-foreground/80"
          }`}
        >
          {etat === "envoi" ? "…" : "OK"}
        </button>
      </div>
      <p className={`text-[10px] font-body mt-1.5 ${fonce ? "text-background/40" : "text-foreground/40"}`}>
        {etat === "erreur" ? "Inscription impossible pour le moment, réessaie plus tard. " : ""}
        Les 10 meilleurs bons plans de la semaine. Désinscription en un clic.{" "}
        <Link to="/privacy" className="underline underline-offset-2">Confidentialité</Link>
      </p>
    </form>
  );
};

export default InscriptionNewsletter;
