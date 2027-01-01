import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import Header from "@/components/Header";
import SEOHead from "@/components/SEOHead";
import Footer from "@/components/Footer";
import { useCookieConsent } from "@/lib/cookie-consent";
import { toast } from "sonner";
import { EDITEUR } from "@/lib/editeur";

const libelle = (v: string, oui: string, non: string) => (v === "accepted" ? oui : v === "rejected" ? non : "Pas encore choisi");

const PrivacyPage = () => {
  const { state, accept, reject, save, reset } = useCookieConsent();
  const { hash } = useLocation();

  useEffect(() => {
    if (hash === "#cookies") document.getElementById("cookies")?.scrollIntoView({ block: "start" });
  }, [hash]);

  const mesure = state.analytics === "accepted";
  const pub = state.marketing === "accepted";

  return (
    <div className="min-h-screen bg-background">
      <Header />
      <SEOHead title={'Politique de confidentialité et cookies | GOLDEALS CLUB'} description={'Comment Goldeals Club traite vos données et utilise les cookies, et comment modifier vos choix.'} canonical="https://www.goldealsclub.com/privacy" />
      <div className="container mx-auto px-4 py-16 max-w-2xl">
        <h1 className="font-display text-3xl md:text-4xl tracking-wider mb-8">Politique de Confidentialité</h1>

        <div className="space-y-8 font-body text-sm text-foreground/70 leading-relaxed">
          <section>
            <h2 className="font-display text-base uppercase tracking-wider mb-3 text-foreground">Données collectées</h2>
            <p>Nous collectons uniquement les données nécessaires au service : adresse email pour la newsletter et les alertes, préférences enregistrées sur votre compte, et — seulement avec votre accord — des mesures de fréquentation et le pixel Meta décrits ci-dessous.</p>
            <p>L'adresse e-mail laissée pour la newsletter du vendredi est enregistrée chez notre prestataire d'envoi Brevo (Sendinblue SAS, France), uniquement pour cet envoi. Chaque e-mail contient un lien de désinscription immédiate ; vous pouvez aussi demander la suppression à contact@goldealsclub.com.</p>
          </section>

          <section>
            <h2 className="font-display text-base uppercase tracking-wider mb-3 text-foreground">Utilisation</h2>
            <p>Vos données servent à vous envoyer les offres demandées, à améliorer la sélection et, si vous l'acceptez, à mesurer nos publicités sur Facebook et Instagram. Nous ne vendons pas vos informations personnelles.</p>
          </section>

          <section id="cookies" className="scroll-mt-24">
            <h2 className="font-display text-base uppercase tracking-wider mb-3 text-foreground">Cookies, mesure d'audience & publicité</h2>
            <p className="mb-3">
              <strong className="text-foreground">Cookies nécessaires</strong> (toujours actifs) : connexion,
              mémorisation des préférences (langue, favoris, thème) et de votre choix sur les cookies.
            </p>
            <p className="mb-3">
              <strong className="text-foreground">Mesure d'audience</strong> (avec votre accord) : pages vues et clics
              vers nos boutiques partenaires, comptés sans identifiant, et référence de clic (offre, source de la visite, emplacement, sans
              donnée personnelle) transmise au réseau d'affiliation de la boutique (Awin, Daisycon ou Kwanko) pour
              attribuer les ventes. Sert à améliorer la sélection.
            </p>
            <p className="mb-3">
              <strong className="text-foreground">Publicité – pixel Meta</strong> (avec votre accord) : le pixel de
              Meta Platforms Ireland Ltd. enregistre les pages vues, les offres consultées et les clics vers les
              boutiques, et dépose les cookies <code>_fbp</code> / <code>_fbc</code> (durée maximale 13 mois). Meta
              s'en sert pour mesurer nos publicités sur Facebook et Instagram et vous y montrer des promos liées à vos
              visites. Meta peut transférer ces données hors de l'Union européenne ; voir la politique de
              confidentialité de Meta (facebook.com/privacy/policy). Sans votre accord, aucun script Meta n'est chargé.
            </p>
            <p className="mb-4">Votre choix est conservé 6 mois ; nous vous le redemandons ensuite. Vous pouvez le changer ici à tout moment.</p>

            <div className="border border-foreground/10 p-4 mt-4 space-y-4">
              <p className="text-[10px] font-display uppercase tracking-[0.2em] text-foreground/40">Vos choix actuels</p>
              <label className="flex items-start gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  className="mt-1 h-4 w-4 accent-foreground"
                  checked={mesure}
                  onChange={(e) => {
                    save({ analytics: e.target.checked, marketing: pub });
                    toast.success(e.target.checked ? "Mesure d'audience activée" : "Mesure d'audience refusée");
                  }}
                />
                <span>
                  <span className="block text-foreground">Mesure d'audience</span>
                  <span className="block text-xs text-foreground/50">{libelle(state.analytics, "Activée", "Refusée")}</span>
                </span>
              </label>
              <label className="flex items-start gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  className="mt-1 h-4 w-4 accent-foreground"
                  checked={pub}
                  onChange={(e) => {
                    save({ analytics: mesure, marketing: e.target.checked });
                    toast.success(e.target.checked ? "Pixel Meta activé" : "Pixel Meta refusé");
                  }}
                />
                <span>
                  <span className="block text-foreground">Publicité (pixel Meta)</span>
                  <span className="block text-xs text-foreground/50">{libelle(state.marketing, "Activée", "Refusée")}</span>
                </span>
              </label>
              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  onClick={() => {
                    accept();
                    toast.success("Tout est accepté");
                  }}
                  className="px-4 py-2 bg-foreground text-background text-[10px] font-display uppercase tracking-[0.2em] hover:bg-foreground/85 transition-colors"
                >
                  Tout accepter
                </button>
                <button
                  onClick={() => {
                    reject();
                    toast.success("Tout est refusé");
                  }}
                  className="px-4 py-2 bg-foreground text-background text-[10px] font-display uppercase tracking-[0.2em] hover:bg-foreground/85 transition-colors"
                >
                  Tout refuser
                </button>
                <button
                  onClick={() => {
                    reset();
                    toast.info("Choix effacés — le bandeau va réapparaître");
                  }}
                  className="px-4 py-2 text-[10px] font-display uppercase tracking-[0.2em] text-foreground/50 hover:text-foreground transition-colors"
                >
                  Réinitialiser
                </button>
              </div>
            </div>
          </section>

          <section>
            <h2 className="font-display text-base uppercase tracking-wider mb-3 text-foreground">Vos droits</h2>
            <p>Conformément au RGPD, vous disposez d'un droit d'accès, de rectification et de suppression de vos données. Responsable du traitement : {EDITEUR.raisonSociale} (SIREN {EDITEUR.siren}), {EDITEUR.adresse}. Écrivez-nous à <a href={`mailto:${EDITEUR.email}`} className="underline hover:text-foreground">{EDITEUR.email}</a>. Vous pouvez aussi saisir la CNIL (cnil.fr).</p>
          </section>

          <p className="text-xs text-foreground/40">Dernière mise à jour : décembre 2026</p>
        </div>
      </div>
      <Footer />
    </div>
  );
};

export default PrivacyPage;
