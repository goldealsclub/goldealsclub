import { useRef, useState } from "react";
import { Flag } from "lucide-react";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { envoyerContact } from "@/lib/envoi-contact";

const MOTIFS: [string, string][] = [
  ["prix", "Le prix est différent chez la boutique"],
  ["stock", "L'offre ou ma taille n'est plus disponible"],
  ["lien", "Le lien mène à une mauvaise page"],
  ["image", "La photo ne correspond pas"],
  ["autre", "Autre chose"],
];

/** « Signaler une offre » sur la fiche (02/01/2027) : envoi réel à l'équipe, confirmation après acceptation. */
export default function SignalerOffre({ id, titre }: { id: string; titre: string }) {
  const [ouvert, setOuvert] = useState(false);
  const [motif, setMotif] = useState("");
  const [message, setMessage] = useState("");
  const [email, setEmail] = useState("");
  const [etat, setEtat] = useState<"saisie" | "envoi" | "envoye">("saisie");
  const [erreur, setErreur] = useState("");
  const debut = useRef(Date.now());

  const envoyer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!motif) { setErreur("Choisissez un motif."); return; }
    setEtat("envoi"); setErreur("");
    const r = await envoyerContact({ type: "signalement", offre: id, titre, motif, message, email, duree: Date.now() - debut.current });
    if (r.ok) setEtat("envoye"); else { setEtat("saisie"); setErreur(r.erreur || ""); }
  };

  return (
    <>
      <button type="button" onClick={() => { setOuvert(true); debut.current = Date.now(); }}
        className="inline-flex items-center gap-1.5 min-h-[44px] text-[11px] font-body text-foreground/65 hover:text-foreground underline-offset-4 hover:underline">
        <Flag className="w-3.5 h-3.5" strokeWidth={1.5} /> Signaler une erreur sur cette offre
      </button>
      <Dialog open={ouvert} onOpenChange={setOuvert}>
        <DialogContent className="max-w-md w-[calc(100vw-2rem)]">
          <DialogTitle className="font-display text-base uppercase tracking-wider">Signaler une erreur</DialogTitle>
          <DialogDescription className="text-xs text-foreground/70">L'équipe Goldeals Club vérifie chaque signalement. Merci !</DialogDescription>
          {etat === "envoye" ? (
            <p className="text-sm py-4" role="status">Merci, votre signalement a bien été transmis. Nous corrigeons l'offre si besoin.</p>
          ) : (
            <form onSubmit={envoyer} className="space-y-3">
              <fieldset className="space-y-1.5">
                <legend className="text-[11px] font-display uppercase tracking-widest text-foreground/70 mb-1">Motif</legend>
                {MOTIFS.map(([k, l]) => (
                  <label key={k} className="flex items-center gap-2 text-sm min-h-[36px] cursor-pointer">
                    <input type="radio" name="motif" value={k} checked={motif === k} onChange={() => setMotif(k)} /> {l}
                  </label>
                ))}
              </fieldset>
              <textarea value={message} onChange={(e) => setMessage(e.target.value)} rows={3} maxLength={2000} placeholder="Précisions (facultatif)"
                className="w-full bg-transparent border border-foreground/20 px-3 py-2 text-sm" aria-label="Précisions" />
              <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Votre e-mail si vous souhaitez une réponse (facultatif)"
                className="w-full bg-transparent border border-foreground/20 px-3 py-2 text-sm" aria-label="E-mail (facultatif)" autoComplete="email" />
              {erreur && <p className="text-sm text-red-700" role="alert">{erreur}</p>}
              <button type="submit" disabled={etat === "envoi"} className="w-full bg-primary text-primary-foreground min-h-[44px] text-[11px] font-display uppercase tracking-[0.18em] disabled:opacity-60">
                {etat === "envoi" ? "Envoi…" : erreur ? "Réessayer" : "Envoyer le signalement"}
              </button>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
