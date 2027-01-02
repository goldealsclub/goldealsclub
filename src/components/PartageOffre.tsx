import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Share2, Copy, Check, Link2, Mail, MessageSquare, MoreHorizontal, Send } from "lucide-react";
import { toast } from "sonner";
import { siWhatsapp, siMessenger, siTelegram, siInstagram, siSnapchat, siSignal, siDiscord, siFacebook, siX, siPinterest, siImessage } from "@/lib/icones-partage";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { useI18n } from "@/lib/i18n";
import { trackEvent } from "@/lib/track-event";
import { CANAUX, lienPartage, messagePartage, sujetPartage, nomProduit, adressePublique, type Canal, type OffrePartagee, type Langue } from "@/lib/partage";

/**
 * « Envoyer ce bon plan à un ami » (02/01/2027) : fenêtre de partage commune à tout le site.
 * Téléphone : panneau qui monte du bas de l'écran ; ordinateur : fenêtre compacte.
 * Deux familles : envoyer en privé (messageries) et publier (réseaux, copier).
 * Le lien partagé est toujours la fiche publique Goldeals Club ; rien n'est envoyé
 * automatiquement, aucun contact n'est lu, aucun clic marchand n'est déclenché.
 */

const ICONES: Record<string, { path: string; hex: string } | undefined> = {
  whatsapp: siWhatsapp, messenger: siMessenger, telegram: siTelegram, instagram: siInstagram, snapchat: siSnapchat,
  signal: siSignal, discord: siDiscord, facebook: siFacebook, x: siX, pinterest: siPinterest, imessage: siImessage,
};

function Icone({ id }: { id: string }) {
  const i = ICONES[id];
  if (i) {
    const fond = id === "snapchat" ? "#FFFC00" : `#${i.hex}`;
    const trait = id === "snapchat" ? "#000" : "#fff";
    return (
      <span className="inline-flex w-11 h-11 rounded-full items-center justify-center shrink-0" style={{ background: fond }} aria-hidden="true">
        <svg viewBox="0 0 24 24" width="22" height="22" fill={trait}><path d={i.path} /></svg>
      </span>
    );
  }
  const Autre = id === "email" ? Mail : id === "sms" ? MessageSquare : id === "copier-lien" ? Link2 : id === "copier-message" ? Copy : id === "natif" ? MoreHorizontal : Send;
  return (
    <span className="inline-flex w-11 h-11 rounded-full items-center justify-center shrink-0 bg-foreground text-background" aria-hidden="true">
      <Autre className="w-5 h-5" strokeWidth={1.75} />
    </span>
  );
}

async function copier(texte: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(texte);
    return true;
  } catch {
    // Repli : sélection d'un champ temporaire (anciens navigateurs intégrés).
    try {
      const z = document.createElement("textarea");
      z.value = texte;
      z.setAttribute("readonly", "");
      z.style.position = "fixed";
      z.style.opacity = "0";
      document.body.appendChild(z);
      z.select();
      const ok = document.execCommand("copy");
      z.remove();
      return ok;
    } catch {
      return false;
    }
  }
}

interface Props {
  /** Offre à partager (message enrichi). Sans offre : page du site (titre + lien). */
  offre?: OffrePartagee | null;
  /** Chemin de la page partagée (par défaut la fiche de l'offre). */
  chemin?: string;
  titre?: string;
  /** Rendu du bouton d'ouverture. */
  declencheur?: (ouvrir: () => void) => ReactNode;
  emplacement?: string;
}

export default function PartageOffre({ offre, chemin, titre, declencheur, emplacement = "carte" }: Props) {
  const { t, lang } = useI18n();
  const langue: Langue = lang === "en" ? "en" : lang === "es" ? "es" : "fr";
  const [ouvert, setOuvert] = useState(false);
  const [copie, setCopie] = useState<string | null>(null);
  const page = chemin || (offre ? `/deal/${offre.id}` : "/");
  const natif = typeof navigator !== "undefined" && typeof navigator.share === "function";
  const [mobile, setMobile] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 639px)");
    const maj = () => setMobile(mq.matches);
    maj();
    mq.addEventListener?.("change", maj);
    return () => mq.removeEventListener?.("change", maj);
  }, []);

  const contenu = (canal: string) => {
    const lien = lienPartage(page, canal);
    const message = offre ? messagePartage(offre, lien, langue) : `${titre || "Goldeals Club"}\n${lien}`;
    return { lien, message, sujet: offre ? sujetPartage(offre, langue) : titre || "Goldeals Club", image: offre?.image_url || undefined, titre: offre ? nomProduit(offre) : titre || "" };
  };
  const mesurer = (action: string, canal: string, ok = true) =>
    trackEvent("share_action", { dealId: offre?.id, metadata: { channel: canal, action, ok, emplacement } });

  const ouvrir = () => {
    setOuvert(true);
    trackEvent("share_open", { dealId: offre?.id, metadata: { emplacement } });
  };

  const viaCanal = async (c: Canal) => {
    const p = contenu(c.id);
    if (c.adresse) {
      mesurer("ouverture_application", c.id);
      window.open(c.adresse(p), c.adresse(p).startsWith("http") ? "_blank" : "_self", "noopener");
      return;
    }
    if (c.copier) {
      const ok = await copier(p.message);
      mesurer("copie_message", c.id, ok);
      if (!ok) { toast.error("Copie impossible : sélectionnez le message ci-dessous."); return; }
      toast.success(c.copier.consigne);
      const cible = c.copier.ouvrir?.();
      if (cible) window.open(cible, "_blank", "noopener");
    }
  };

  const copierLien = async () => {
    const ok = await copier(adressePublique(page));
    mesurer("copie_lien", "copier-lien", ok);
    if (ok) { setCopie("lien"); toast.success(t.copied); setTimeout(() => setCopie(null), 2000); } else toast.error("Copie impossible.");
  };
  const copierMessage = async () => {
    const ok = await copier(contenu("copie").message);
    mesurer("copie_message", "copier-message", ok);
    if (ok) { setCopie("message"); toast.success("Message copié."); setTimeout(() => setCopie(null), 2000); } else toast.error("Copie impossible.");
  };
  const partageNatif = async () => {
    const p = contenu("natif");
    try {
      await navigator.share({ title: p.sujet, text: p.message.replace(p.lien, "").trim(), url: p.lien });
      // Le navigateur ne dit pas quelle application a été choisie : « natif » seulement.
      mesurer("partage_natif", "natif", true);
    } catch (e) {
      if ((e as Error)?.name !== "AbortError") mesurer("partage_natif", "natif", false);
    }
  };

  const canaux = useMemo(() => CANAUX.filter((c) => !c.visible || c.visible()), [ouvert]); // eslint-disable-line react-hooks/exhaustive-deps
  const prives = canaux.filter((c) => c.groupe === "prive");
  const publics = canaux.filter((c) => c.groupe === "public");
  const apercu = offre ? contenu("apercu").message : "";

  const Tuile = ({ id, nom, onClick, etiquette }: { id: string; nom: string; onClick: () => void; etiquette?: string }) => (
    <button type="button" onClick={onClick} className="flex flex-col items-center gap-1.5 min-w-0 p-1.5 rounded-md hover:bg-accent/40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-foreground" aria-label={etiquette || nom}>
      <Icone id={id} />
      <span className="text-[11px] font-body text-foreground/80 leading-tight text-center line-clamp-2 w-full min-h-[2.2em]">{nom}</span>
    </button>
  );

  return (
    <>
      {declencheur ? declencheur(ouvrir) : (
        <button type="button" onClick={ouvrir} className="inline-flex items-center justify-center min-w-[40px] min-h-[40px] p-2 hover:bg-accent/50 rounded-sm transition-colors text-foreground/60 hover:text-foreground" aria-label={t.share}>
          <Share2 className="w-4 h-4" strokeWidth={1.5} />
        </button>
      )}
      <Dialog open={ouvert} onOpenChange={setOuvert}>
        <DialogContent
          className={mobile
            ? "grid-cols-[minmax(0,1fr)] top-auto bottom-0 translate-y-0 left-0 translate-x-0 max-w-none rounded-t-2xl rounded-b-none p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] max-h-[88vh] overflow-y-auto data-[state=open]:slide-in-from-bottom data-[state=closed]:slide-out-to-bottom data-[state=open]:zoom-in-100 data-[state=closed]:zoom-out-100 data-[state=open]:slide-in-from-left-0 data-[state=closed]:slide-out-to-left-0 data-[state=open]:slide-in-from-top-[100%]"
            : "grid-cols-[minmax(0,1fr)] max-w-md p-6 max-h-[88vh] overflow-y-auto"}
          onClick={(e) => e.stopPropagation()}
        >
          {mobile && <div className="mx-auto -mt-1 mb-1 h-1 w-10 rounded-full bg-foreground/20" aria-hidden="true" />}
          <DialogTitle className="font-display text-base tracking-wider uppercase pr-8">Envoyer ce bon plan à un ami</DialogTitle>
          <DialogDescription className="sr-only">Choisissez une application : le message est prérempli, vous choisissez le destinataire et envoyez vous-même.</DialogDescription>
          {offre && (
            <div className="flex items-center gap-3 border border-foreground/10 p-2.5">
              {offre.image_url && <img src={offre.image_url} alt="" className="w-14 h-14 object-contain bg-photo shrink-0" loading="lazy" />}
              <div className="min-w-0">
                <p className="font-display text-xs uppercase tracking-wide line-clamp-2">{nomProduit(offre)}</p>
                <p className="text-[11px] font-body text-foreground/70 mt-0.5">{apercu.split("\n").slice(3, 5).filter(Boolean).join(" · ")}</p>
              </div>
            </div>
          )}

          <div>
            <p className="text-[10px] font-display uppercase tracking-[0.18em] text-foreground/60 mb-2">Envoyer en privé</p>
            {natif && (
              <button type="button" onClick={partageNatif} className="mb-3 w-full flex items-center justify-center gap-2 min-h-[44px] bg-primary text-primary-foreground text-[11px] font-display uppercase tracking-[0.15em] hover:bg-foreground/80">
                <Share2 className="w-4 h-4" strokeWidth={1.75} /> Choisir une application de mon téléphone
              </button>
            )}
            <div className="grid grid-cols-[repeat(auto-fill,minmax(68px,1fr))] gap-1">
              {prives.map((c) => (
                <Tuile key={c.id} id={c.id} nom={c.nom} onClick={() => void viaCanal(c)}
                  etiquette={c.id === "messenger" ? "Envoyer sur Messenger (message copié, puis Messenger ouvert)" : c.copier ? `${c.nom} : copier le message puis ouvrir l'application` : `Envoyer par ${c.nom}`} />
              ))}
            </div>
          </div>

          <div>
            <p className="text-[10px] font-display uppercase tracking-[0.18em] text-foreground/60 mb-2">Publier et partager</p>
            <div className="grid grid-cols-[repeat(auto-fill,minmax(68px,1fr))] gap-1">
              {publics.map((c) => (
                <Tuile key={c.id} id={c.id} nom={c.id === "facebook" ? "Publier sur Facebook" : c.nom} onClick={() => void viaCanal(c)} etiquette={c.id === "facebook" ? "Publier sur Facebook" : `Partager sur ${c.nom}`} />
              ))}
              <Tuile id="copier-lien" nom={copie === "lien" ? "Lien copié" : t.copyLink} onClick={() => void copierLien()} />
              {offre && <Tuile id="copier-message" nom={copie === "message" ? "Copié" : "Copier le message"} onClick={() => void copierMessage()} />}
              {natif && <Tuile id="natif" nom="Plus d'applications" onClick={() => void partageNatif()} />}
            </div>
          </div>

          {offre && (
            <details className="text-[11px] font-body text-foreground/70">
              <summary className="cursor-pointer select-none">Voir le message envoyé</summary>
              {/* adresse longue : coupée n'importe où plutôt que d'élargir la fenêtre (cause du débordement de 52 à 91 px) */}
              <pre className="mt-2 whitespace-pre-wrap break-words [overflow-wrap:anywhere] max-w-full font-body bg-foreground/[0.04] p-3 border border-foreground/10 select-all">{apercu}</pre>
            </details>
          )}
          {copie && <span className="sr-only" role="status"><Check /> copié</span>}
          <button type="button" onClick={() => setOuvert(false)} className="w-full min-h-[44px] border border-foreground/20 text-[11px] font-display uppercase tracking-[0.18em] hover:border-foreground/50">Fermer</button>
        </DialogContent>
      </Dialog>
    </>
  );
}
