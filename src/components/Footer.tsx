import { Link } from "react-router-dom";
import { useI18n } from "@/lib/i18n";
import { categoryList } from "@/lib/data";
import TelegramJoin from "@/components/TelegramJoin";
import SuivezNous from "@/components/SuivezNous";
import InscriptionNewsletter from "@/components/InscriptionNewsletter";
import AvisInvitation from "@/components/AvisInvitation";
import { EDITEUR } from "@/lib/editeur";

const Footer = () => {
  const { t } = useI18n();

  const categoryKeys = {
    sneakers: t.sneakers,
    jackets: t.jackets,
    hoodies: t.hoodies,
    tshirts: t.tshirts,
    pants: t.pants,
    accessories: t.accessories,
  };

  return (
    <footer className="bg-foreground text-background/70">
      <div className="container mx-auto px-4 py-16">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-12">
          {/* Brand */}
          <div>
            <h3 className="font-display text-lg text-background mb-3 tracking-wider">GOLDEALS CLUB</h3>
            <p className="text-xs font-body leading-relaxed text-background/50">{t.footerTagline}</p>
            <SuivezNous variant="footer" />
          </div>

          {/* Nav */}
          <div>
            <h4 className="font-display text-[11px] uppercase tracking-[0.2em] text-background/40 mb-4">{t.footerNav}</h4>
            <div className="flex flex-col gap-2">
              <Link to="/" className="text-xs font-body text-background/60 hover:text-background transition-colors">{t.home}</Link>
              <Link to="/favorites" className="text-xs font-body text-background/60 hover:text-background transition-colors">{t.favorites}</Link>
              <Link to="/cadeaux" className="text-xs font-body text-background/60 hover:text-background transition-colors">Idées cadeaux</Link>
              <Link to="/soldes" className="text-xs font-body text-background/60 hover:text-background transition-colors">Soldes</Link>
              <Link to="/trends" className="text-xs font-body text-background/60 hover:text-background transition-colors">{t.trends}</Link>
              <Link to="/sellers" className="text-xs font-body text-background/60 hover:text-background transition-colors">{t.sellers}</Link>
              <Link to="/media-kit" className="text-xs font-body text-background/60 hover:text-background transition-colors">Marques & partenaires</Link>
            </div>
          </div>

          {/* Categories */}
          <div>
            <h4 className="font-display text-[11px] uppercase tracking-[0.2em] text-background/40 mb-4">{t.footerCategories}</h4>
            <div className="flex flex-col gap-2">
              {categoryList.map((cat) => (
                <Link key={cat.key} to={`/category/${cat.key}`} className="text-xs font-body text-background/60 hover:text-background transition-colors">
                  {categoryKeys[cat.key]}
                </Link>
              ))}
            </div>
          </div>

          {/* Canal Telegram + newsletter Brevo (affichée seulement quand la clé est installée) */}
          <div>
            <TelegramJoin variant="footer" />
            <InscriptionNewsletter variant="footer" source="footer" />
          </div>
        </div>

        <AvisInvitation />

        <div className="border-t border-background/10 mt-12 pt-8 flex flex-col md:flex-row items-center justify-between gap-4">
          <p className="text-[10px] font-body text-background/30">© 2026 GOLDEALS CLUB. All rights reserved.</p>
          <div className="flex flex-wrap justify-center gap-x-6 gap-y-2">
            <Link to="/about" className="text-[10px] font-body text-background/30 hover:text-background/60 transition-colors">{t.footerAbout}</Link>
            <Link to="/contact" className="text-[10px] font-body text-background/30 hover:text-background/60 transition-colors">{t.footerContact}</Link>
            <Link to="/privacy" className="text-[10px] font-body text-background/30 hover:text-background/60 transition-colors">{t.footerPrivacy}</Link>
            <Link to="/privacy#cookies" className="text-[10px] font-body text-background/30 hover:text-background/60 transition-colors">Cookies</Link>
            <Link to="/terms" className="text-[10px] font-body text-background/30 hover:text-background/60 transition-colors">{t.footerTerms}</Link>
            <Link to="/mentions-legales" className="text-[10px] font-body text-background/30 hover:text-background/60 transition-colors">Mentions légales</Link>
          </div>
        </div>
        <div className="mt-12 pt-6 border-t border-background/10 text-center">
          <p className="text-[9px] font-body text-background/20">© {new Date().getFullYear()} GOLDEALS CLUB. Tous droits réservés.</p>
          <p className="text-[9px] font-body text-background/30 mt-2">
            Édité par {EDITEUR.raisonSociale}, SAS au capital de {EDITEUR.capital} — SIREN {EDITEUR.siren} ({EDITEUR.rcs}) — TVA {EDITEUR.tva} — {EDITEUR.adresse}
          </p>
          <p className="text-[9px] font-body text-background/30 mt-1">
            Liens affiliés : nous pouvons toucher une commission sur vos achats, sans surcoût pour vous.
          </p>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
