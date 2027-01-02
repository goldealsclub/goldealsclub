import { useRef, useState } from "react";
import Header from "@/components/Header";
import SEOHead from "@/components/SEOHead";
import Footer from "@/components/Footer";
import { Send } from "lucide-react";
import { envoyerContact } from "@/lib/envoi-contact";

/**
 * Contact (02/01/2027) : le message part réellement (Brevo, côté serveur) et « Message envoyé »
 * n'apparaît qu'après acceptation. En cas d'échec, le texte reste et l'on peut réessayer.
 */
const ContactPage = () => {
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [site, setSite] = useState("");
  const [etat, setEtat] = useState<"saisie" | "envoi" | "envoye">("saisie");
  const [erreur, setErreur] = useState("");
  const [erreurs, setErreurs] = useState<Record<string, string>>({});
  const debut = useRef(Date.now());

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (etat === "envoi") return;
    setEtat("envoi");
    setErreur("");
    setErreurs({});
    const r = await envoyerContact({ type: "contact", email, message, site, duree: Date.now() - debut.current });
    if (r.ok) setEtat("envoye");
    else { setEtat("saisie"); setErreur(r.erreur || ""); setErreurs(r.erreurs || {}); }
  };

  const champ = "w-full bg-transparent border border-foreground/15 px-4 py-3 text-sm font-body placeholder:text-foreground/40 focus:outline-none focus:border-foreground/50";
  return (
    <div className="min-h-screen bg-background">
      <Header />
      <SEOHead title={'Contact | GOLDEALS CLUB'} description={"Une question, une remarque ou un partenariat ? Écrivez à l'équipe Goldeals Club."} canonical="https://www.goldealsclub.com/contact" />
      <main className="container mx-auto px-4 py-16 max-w-lg">
        <h1 className="font-display text-3xl md:text-4xl tracking-wider mb-8">Contact</h1>
        <p className="font-body text-sm text-foreground/70 mb-8">
          Vous pouvez aussi nous écrire directement à{" "}
          <a href="mailto:contact@goldealsclub.com" className="text-primary underline underline-offset-4">contact@goldealsclub.com</a>
        </p>

        {etat === "envoye" ? (
          <div className="text-center py-16" role="status">
            <Send className="w-8 h-8 text-foreground/30 mx-auto mb-4" strokeWidth={1.5} />
            <p className="font-body text-sm text-foreground/75">Merci ! Votre message a bien été transmis à l'équipe Goldeals Club. Nous vous répondons à l'adresse indiquée.</p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-6" noValidate>
            <div>
              <label htmlFor="contact-email" className="text-[11px] font-display uppercase tracking-widest text-foreground/70 mb-2 block">Email</label>
              <input id="contact-email" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)}
                aria-invalid={!!erreurs.email} aria-describedby={erreurs.email ? "err-email" : undefined} className={champ} placeholder="votre@email.com" />
              {erreurs.email && <p id="err-email" className="text-xs text-red-700 mt-1">{erreurs.email}</p>}
            </div>
            <div>
              <label htmlFor="contact-message" className="text-[11px] font-display uppercase tracking-widest text-foreground/70 mb-2 block">Message</label>
              <textarea id="contact-message" required rows={6} maxLength={5000} value={message} onChange={(e) => setMessage(e.target.value)}
                aria-invalid={!!erreurs.message} aria-describedby={erreurs.message ? "err-message" : undefined} className={`${champ} resize-y`} placeholder="Votre message..." />
              {erreurs.message && <p id="err-message" className="text-xs text-red-700 mt-1">{erreurs.message}</p>}
            </div>
            {/* piège à robots : invisible pour les personnes */}
            <div aria-hidden="true" className="absolute -left-[9999px] w-px h-px overflow-hidden">
              <label>Site <input tabIndex={-1} autoComplete="off" value={site} onChange={(e) => setSite(e.target.value)} name="site" /></label>
            </div>
            {erreur && <p className="text-sm text-red-700" role="alert">{erreur}</p>}
            <button type="submit" disabled={etat === "envoi"}
              className="w-full bg-primary text-primary-foreground px-8 py-4 min-h-[44px] text-[11px] font-display uppercase tracking-[0.2em] hover:bg-foreground/80 transition-colors disabled:opacity-60">
              {etat === "envoi" ? "Envoi…" : erreur ? "Réessayer" : "Envoyer"}
            </button>
          </form>
        )}
      </main>
      <Footer />
    </div>
  );
};

export default ContactPage;
