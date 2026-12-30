import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Bell, BellRing } from "lucide-react";
import { trackEvent } from "@/lib/track-event";
import type { Deal } from "@/lib/data";

let actifCache: Promise<boolean> | null = null;
const alertesActives = () =>
  (actifCache ??= fetch("/api/alerte-prix")
    .then((r) => (r.ok ? r.json() : {}))
    .then((j: { actif?: boolean }) => !!j.actif)
    .catch(() => false));

const CLE_EMAIL = "gdc:email-alertes";
const cleOffre = (id: string) => `gdc:alerte-prix:${id}`;
const lire = (k: string) => { try { return localStorage.getItem(k) || ""; } catch { return ""; } };
const ecrire = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* navigation privée */ } };

/**
 * « Prévenir si le prix baisse » (fiche produit) : e-mail seulement, sans compte.
 * Chaque matin, après le catalogue, un e-mail part si le prix baisse d'au moins 5 %
 * (api/alerte-prix.js). Remplace l'ancien bouton qui ne prévenait jamais personne.
 */
const AlertePrix = ({ deal }: { deal: Deal }) => {
  const [visible, setVisible] = useState(false);
  const [ouvert, setOuvert] = useState(false);
  const [email, setEmail] = useState("");
  const [piege, setPiege] = useState("");
  const [etat, setEtat] = useState<"repos" | "envoi" | "ok" | "erreur" | "trop">("repos");

  useEffect(() => {
    alertesActives().then(setVisible);
    setEmail(lire(CLE_EMAIL));
    setEtat(lire(cleOffre(deal.id)) ? "ok" : "repos");
  }, [deal.id]);
  if (!visible) return null;

  if (etat === "ok") {
    return (
      <p className="flex items-center gap-2 text-xs font-body text-foreground/70 mt-4">
        <BellRing className="w-4 h-4" strokeWidth={1.5} />
        Alerte activée : nous vous écrirons si le prix baisse d'au moins 5 %.
      </p>
    );
  }

  if (!ouvert) {
    return (
      <button type="button" onClick={() => setOuvert(true)}
        className="flex items-center gap-2 text-xs font-body text-foreground/60 hover:text-foreground transition-colors mt-4">
        <Bell className="w-4 h-4" strokeWidth={1.5} />
        Prévenir si le prix baisse
      </button>
    );
  }

  const envoyer = async (e: React.FormEvent) => {
    e.preventDefault();
    setEtat("envoi");
    try {
      const r = await fetch("/api/alerte-prix", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email, id: deal.id, prix: deal.sale_price, site: piege }),
      });
      if (r.status === 429) { setEtat("trop"); return; }
      if (!r.ok) throw new Error(String(r.status));
      ecrire(CLE_EMAIL, email);
      ecrire(cleOffre(deal.id), new Date().toISOString());
      setEtat("ok");
      trackEvent("social_follow", { metadata: { reseau: "alerte_prix", emplacement: "fiche" } });
    } catch {
      setEtat("erreur");
    }
  };

  return (
    <form onSubmit={envoyer} className="mt-4 border border-foreground/15 px-4 py-4">
      <p className="flex items-center gap-2 font-display text-xs uppercase tracking-widest mb-1">
        <Bell className="w-4 h-4" strokeWidth={1.5} /> Alerte baisse de prix
      </p>
      <p className="text-xs font-body text-foreground/60 mb-3">
        On vérifie le prix chez {deal.merchant} chaque nuit et vous écrivons s'il baisse d'au moins 5 %. Sans compte, gratuit.
      </p>
      <div className="flex gap-2 max-w-md">
        <input
          type="email"
          required
          autoComplete="email"
          inputMode="email"
          placeholder="ton@email.fr"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          aria-label="Adresse e-mail"
          className="flex-1 min-w-0 px-3 py-2 text-base sm:text-xs font-body border border-foreground/15 bg-transparent outline-none focus:border-foreground/40"
        />
        <input type="text" tabIndex={-1} autoComplete="off" value={piege} onChange={(e) => setPiege(e.target.value)} className="hidden" aria-hidden="true" />
        <button type="submit" disabled={etat === "envoi"}
          className="px-4 py-2 text-[10px] font-display uppercase tracking-widest bg-primary text-primary-foreground hover:bg-foreground/80 transition-colors disabled:opacity-50 whitespace-nowrap">
          {etat === "envoi" ? "…" : "M'alerter"}
        </button>
      </div>
      <p className="text-[10px] font-body text-foreground/40 mt-2">
        {etat === "erreur" ? "Alerte impossible pour le moment, réessaie plus tard. " : ""}
        {etat === "trop" ? "Tu suis déjà 30 articles : c'est le maximum. " : ""}
        Désinscription en un clic dans chaque e-mail.{" "}
        <Link to="/privacy" className="underline underline-offset-2">Confidentialité</Link>
      </p>
    </form>
  );
};

export default AlertePrix;
