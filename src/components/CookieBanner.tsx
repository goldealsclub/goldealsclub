import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Cookie } from "lucide-react";
import { consentPending, useCookieConsent } from "@/lib/cookie-consent";

/**
 * Bandeau de consentement (règles CNIL) :
 *  - « Tout refuser » aussi visible et aussi simple que « Tout accepter » ;
 *  - choix détaillé par finalité (mesure d'audience / publicité Meta) via « Personnaliser » ;
 *  - rien n'est déposé avant un choix ; le choix se modifie à tout moment (pied de page → Cookies).
 */
const bouton =
  "px-4 md:px-5 py-2.5 text-[10px] font-display uppercase tracking-[0.2em] transition-colors";
const principal = `${bouton} bg-foreground text-background hover:bg-foreground/85`;

const Interrupteur = ({
  id,
  titre,
  texte,
  actif,
  onChange,
}: {
  id: string;
  titre: string;
  texte: string;
  actif: boolean;
  onChange: (v: boolean) => void;
}) => (
  <label htmlFor={id} className="flex items-start gap-3 py-2 cursor-pointer">
    <input
      id={id}
      type="checkbox"
      checked={actif}
      onChange={(e) => onChange(e.target.checked)}
      className="mt-0.5 h-4 w-4 accent-foreground"
    />
    <span>
      <span className="block font-display text-[10px] uppercase tracking-[0.2em] text-foreground">{titre}</span>
      <span className="block font-body text-xs text-foreground/60 leading-relaxed">{texte}</span>
    </span>
  </label>
);

const CookieBanner = () => {
  const { state, accept, reject, save } = useCookieConsent();
  const [detail, setDetail] = useState(false);
  const [mesure, setMesure] = useState(state.analytics === "accepted");
  const [pub, setPub] = useState(state.marketing === "accepted");

  useEffect(() => {
    setMesure(state.analytics === "accepted");
    setPub(state.marketing === "accepted");
  }, [state.analytics, state.marketing]);

  if (!consentPending(state)) return null;

  return (
    <div
      role="dialog"
      aria-live="polite"
      aria-label="Consentement aux cookies"
      className="fixed bottom-0 left-0 right-0 z-[60] border-t border-foreground/15 bg-background shadow-[0_-12px_40px_rgba(0,0,0,0.18)]"
    >
      <div className="container mx-auto px-3 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] md:px-4 md:py-3">
        <div className="flex flex-col lg:flex-row gap-2 md:gap-3 lg:gap-8 lg:items-center">
          <div className="flex gap-3 flex-1">
            <Cookie className="hidden md:block w-4 h-4 mt-1 shrink-0 text-foreground/50" strokeWidth={1.5} />
            <div className="flex-1">
              <p className="hidden md:block font-display text-[11px] uppercase tracking-[0.22em] text-foreground mb-1">
                Cookies, mesure d'audience & publicité
              </p>
              {/* Téléphone : texte court (la bannière ne doit pas cacher l'offre vedette, son prix ni son bouton). */}
              <p className="md:hidden font-body text-[12px] text-foreground/85 leading-snug">
                <span className="font-display uppercase tracking-[0.12em] text-foreground text-[10.5px]">Cookies</span> ·{" "}
                <span className="max-[359px]:hidden">Avec votre accord : mesure d'audience, clics vers les boutiques (affiliation) et pubs Meta. Refuser ne bloque rien, modifiable à tout moment.</span>
                <span className="min-[360px]:hidden">Mesure d'audience, clics affiliés et pubs Meta, avec votre accord. Refuser ne bloque rien.</span>{" "}
                <Link to="/privacy#cookies" className="underline underline-offset-2">En savoir plus</Link>
              </p>
              <p className="hidden md:block font-body text-[12.5px] text-foreground/65 leading-snug max-w-3xl">
                Avec votre accord, nous mesurons la fréquentation et les clics vers nos boutiques partenaires (Awin, Daisycon, Kwanko),
                et utilisons le pixel Meta pour mesurer nos publicités Facebook / Instagram. Refuser n'empêche pas
                d'utiliser le site ; vous pouvez changer d'avis à tout moment (lien « Cookies » en bas de page).{" "}
                <Link to="/privacy#cookies" className="underline underline-offset-2 hover:text-foreground transition-colors">
                  En savoir plus
                </Link>
                .
              </p>

              {detail && (
                <div className="mt-3 border-t border-foreground/10 pt-2 max-w-2xl">
                  <Interrupteur
                    id="consent-mesure"
                    titre="Mesure d'audience"
                    texte="Pages vues et clics vers les boutiques, comptés sans identifiant, pour améliorer la sélection."
                    actif={mesure}
                    onChange={setMesure}
                  />
                  <Interrupteur
                    id="consent-pub"
                    titre="Publicité (Meta)"
                    texte="Pixel Meta : mesure de nos pubs Facebook / Instagram et promos adaptées à vos visites. Données transmises à Meta."
                    actif={pub}
                    onChange={setPub}
                  />
                </div>
              )}
            </div>
          </div>

          <div className="grid grid-cols-3 md:flex md:flex-wrap items-center gap-1.5 md:gap-2 shrink-0 [&>button]:px-1 [&>button]:py-2 [&>button]:min-h-[38px] [&>button]:tracking-[0.08em] max-[359px]:[&>button]:text-[9px] max-[359px]:[&>button]:tracking-[0.03em] md:[&>button]:px-5 md:[&>button]:py-2.5 md:[&>button]:tracking-[0.2em]">
            <button onClick={reject} className={principal}>
              Tout refuser
            </button>
            {detail ? (
              <button onClick={() => save({ analytics: mesure, marketing: pub })} className={principal}>
                Enregistrer mes choix
              </button>
            ) : (
              <button
                onClick={() => setDetail(true)}
                className={`${bouton} border border-foreground/15 text-foreground/70 hover:text-foreground hover:border-foreground/40`}
              >
                Personnaliser
              </button>
            )}
            <button onClick={accept} className={principal}>
              Tout accepter
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default CookieBanner;
