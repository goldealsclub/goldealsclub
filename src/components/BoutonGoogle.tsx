// Bouton « Se connecter avec Google » officiel (Google Identity Services).
// La fenêtre Google affiche alors « goldealsclub.com » et non l'adresse technique du serveur
// Supabase (wyfqswrhlupauvwutlla.supabase.co), qui inquiétait les visiteurs.
// Google renvoie un jeton d'identité que Supabase vérifie (signInWithIdToken), avec un nonce.
import { useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

export const GOOGLE_CLIENT_ID = "557050495509-d7hjanmhvu2kqiuqg0nmgag4kihvsnj0.apps.googleusercontent.com";

type Gis = {
  accounts: {
    id: {
      initialize: (o: Record<string, unknown>) => void;
      renderButton: (el: HTMLElement, o: Record<string, unknown>) => void;
    };
  };
};

let chargement: Promise<Gis> | null = null;
function chargerGis(): Promise<Gis> {
  const w = window as unknown as { google?: Gis };
  if (w.google?.accounts?.id) return Promise.resolve(w.google);
  if (!chargement) {
    chargement = new Promise((ok, ko) => {
      const s = document.createElement("script");
      s.src = "https://accounts.google.com/gsi/client";
      s.async = true;
      s.onload = () => (w.google ? ok(w.google) : ko(new Error("gsi absent")));
      s.onerror = () => { chargement = null; ko(new Error("gsi indisponible")); };
      document.head.appendChild(s);
    });
  }
  return chargement;
}

async function sha256Hex(texte: string) {
  const h = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(texte));
  return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

type Props = {
  onConnecte: () => void;
  onErreur: (message: string) => void;
  /** Si le bouton Google ne peut pas s'afficher (bloqueur, réseau) : ancienne méthode par redirection. */
  repli: () => void;
};

export default function BoutonGoogle({ onConnecte, onErreur, repli }: Props) {
  const zone = useRef<HTMLDivElement>(null);
  const [indispo, setIndispo] = useState(false);

  useEffect(() => {
    let annule = false;
    (async () => {
      try {
        const brut = [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, "0")).join("");
        const nonceHache = await sha256Hex(brut);
        const google = await chargerGis();
        if (annule || !zone.current) return;
        google.accounts.id.initialize({
          client_id: GOOGLE_CLIENT_ID,
          nonce: nonceHache,
          ux_mode: "popup",
          use_fedcm_for_button: true,
          callback: async ({ credential }: { credential?: string }) => {
            if (!credential) return onErreur("La connexion Google a échoué. Réessayez.");
            const { error } = await supabase.auth.signInWithIdToken({ provider: "google", token: credential, nonce: brut });
            if (error) onErreur("La connexion Google a échoué. Réessayez ou utilisez votre e-mail.");
            else onConnecte();
          },
        });
        const largeur = Math.min(400, Math.max(240, zone.current.clientWidth || 320));
        google.accounts.id.renderButton(zone.current, {
          type: "standard",
          theme: "outline",
          size: "large",
          text: "continue_with",
          shape: "rectangular",
          logo_alignment: "center",
          locale: "fr",
          width: largeur,
        });
      } catch {
        if (!annule) setIndispo(true);
      }
    })();
    return () => { annule = true; };
  }, [onConnecte, onErreur]);

  if (indispo) {
    return (
      <button
        type="button"
        onClick={repli}
        className="w-full flex items-center justify-center gap-3 border border-foreground/15 py-3 text-sm font-body text-foreground/70 hover:border-foreground/30 hover:text-foreground transition-colors"
      >
        Continuer avec Google
      </button>
    );
  }
  return <div ref={zone} className="w-full flex justify-center min-h-[44px]" />;
}
