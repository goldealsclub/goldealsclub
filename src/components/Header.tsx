import React, { useState, useEffect } from "react";
import { Link, useLocation } from "react-router-dom";
import { Search, Heart, Menu, X, RefreshCw, User, TrendingUp, Download } from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import { useI18n, Lang } from "@/lib/i18n";
import { useFavorites } from "@/lib/favorites";
import { useGender, matchesMerchant } from "@/lib/gender-context";
import type { Gender } from "@/lib/data";
import { getLastUpdatedDate } from "@/lib/data";
import logo from "@/assets/logo.png";
import partnerSnipes from "@/assets/partner-snipes.png";
import partnerKappa from "@/assets/partner-kappa.png";
import partnerSneakin from "@/assets/partner-sneakin.svg";
import partnerSportOutlet from "@/assets/partner-sportoutlet.png";
import partnerSportIsGood from "@/assets/partner-sportisgood.svg";
import partnerPlanetFoot from "@/assets/partner-planetfoot.png";
import partnerJdSports from "@/assets/partner-jdsports.png";
import partnerDirectRunning from "@/assets/partner-directrunning.svg";
import partnerAtmosfera from "@/assets/partner-atmosferasport.png";
import partnerBasketCenter from "@/assets/partner-basketcenter.svg";
import partnerDirectRunningDark from "@/assets/partner-directrunning-dark.svg";
import partnerSneakids from "@/assets/partner-sneakids.svg";
import partnerFootStore from "@/assets/partner-foot-store.svg";
import BrandBanner from "@/components/BrandBanner";
import SearchOverlay from "@/components/SearchOverlay";
import AlertPreferences from "@/components/AlertPreferences";
import { ALERTES_EMAIL_ACTIVES } from "@/lib/fonctionnalites";
import { format } from "date-fns";
import { fr } from "date-fns/locale";
import { useAdmin } from "@/hooks/use-admin";
import ThemeToggle from "@/components/ThemeToggle";
import { useInstallPrompt } from "@/hooks/use-install-prompt";
import TelegramJoin from "@/components/TelegramJoin";

const languages: { code: Lang; label: string }[] = [
  { code: "fr", label: "FR" },
  { code: "en", label: "EN" },
  { code: "es", label: "ES" },
];

const Header = () => {
  const { t, lang, setLang } = useI18n();
  const { favorites } = useFavorites();
  const { gender, setGender, merchant, setMerchant, filteredDeals, allDeals } = useGender();
  const { user, signOut } = useAuth();
  const { isAdmin } = useAdmin();
  const { canInstall, isIos, isMobile, isStandalone, install } = useInstallPrompt();
  const location = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  // En-tête masqué quand on descend (plus de place pour les articles), réaffiché dès qu'on remonte.
  const [masque, setMasque] = useState(false);
  useEffect(() => {
    let dernier = window.scrollY;
    let raf = 0;
    const onScroll = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const y = window.scrollY;
        if (y < 300) setMasque(false);
        else if (y > dernier + 6) setMasque(true);
        else if (y < dernier - 6) setMasque(false);
        if (Math.abs(y - dernier) > 6) dernier = y;
      });
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => { window.removeEventListener("scroll", onScroll); cancelAnimationFrame(raf); };
  }, []);

  // Global ⌘K / Ctrl+K shortcut to open search
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // Track scroll with hysteresis to prevent jitter
  useEffect(() => {
    let ticking = false;
    const onScroll = () => {
      if (!ticking) {
        ticking = true;
        requestAnimationFrame(() => {
          setScrolled((prev) => {
            // L'en-tête réduit fait varier la page d'environ 120 px : l'écart entre
            // les deux seuils doit être plus grand, sinon l'en-tête s'ouvre et se
            // referme en boucle (saccades en remontant vers le haut de la page).
            if (prev && window.scrollY < 8) return false;
            if (!prev && window.scrollY > 240) return true;
            return prev;
          });
          ticking = false;
        });
      }
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const isHomePage = location.pathname === "/" || location.pathname === "/index";

  const handleGenderClick = (key: Gender | "all") => {
    setGender(key);
    if (isHomePage) {
      setTimeout(() => {
        document.getElementById("deals-section")?.scrollIntoView({ behavior: "smooth" });
      }, 50);
    }
  };

  const genderTabs: { key: Gender | "all"; label: string }[] = [
    { key: "all", label: t.all },
    { key: "homme", label: t.men },
    { key: "femme", label: t.women },
    { key: "enfant", label: t.kids },
  ];

  const navLinks = [
    { to: "/", label: t.home },
    { to: "/category/sneakers", label: t.sneakers },
    { to: "/category/vestes", label: t.jackets },
    { to: "/category/hoodies", label: t.hoodies },
    // Lien de saison : idées cadeaux jusqu'au 24 décembre, soldes le reste de l'année.
    (() => { const n = new Date(); return n.getMonth() === 11 && n.getDate() <= 24 ? { to: "/cadeaux", label: "Idées cadeaux" } : { to: "/soldes", label: "Soldes" }; })(),
    { to: "/trends", label: t.trends },
  ];


  return (
    <header className={`sticky top-0 z-50 bg-background border-b border-foreground/8 will-change-transform transition-transform duration-300 ${
      // Le logo dépasse un peu sous l'en-tête : on le fait sortir entièrement, et sans capter les clics.
      masque && !menuOpen && !searchOpen ? "-translate-y-[calc(100%+4rem)] pointer-events-none" : ""
    }`}>
      {/* Collapsible top bars */}
      <div
        className={`transition-all duration-300 overflow-hidden ${
          scrolled ? "max-h-0 opacity-0" : "max-h-40 opacity-100"
        }`}
      >
        {/* Update date bar */}
        {getLastUpdatedDate() && (
          <div className="bg-primary/5 border-b border-foreground/6">
            <div className="container mx-auto px-4 flex items-center justify-center gap-1.5 h-7">
              <RefreshCw className="w-3 h-3 text-foreground/40" />
              <span className="text-[10px] font-body text-foreground/50">
                Deals actualisés le {format(new Date(getLastUpdatedDate()), "dd MMM yyyy 'à' HH:mm", { locale: fr })}
              </span>
              <span className="text-foreground/20 text-[10px] mx-1">·</span>
              <TelegramJoin variant="bar" />
            </div>
          </div>
        )}
        {/* Partner bar — clickable merchant filters */}
        <div className="border-b border-foreground/6 bg-background">
          <div className="container mx-auto px-4 h-12 md:h-14 flex items-center">
            <div className="flex items-center gap-3 md:gap-4 xl:gap-6 overflow-x-auto brand-scroll w-full justify-start md:[justify-content:safe_center]">
              <span className="text-[9px] md:text-[10px] font-display uppercase tracking-[0.18em] md:tracking-[0.2em] text-foreground/40 whitespace-nowrap shrink-0">
                <span className="md:hidden">Partenaires</span>
                <span className="hidden md:inline">En partenariat avec</span>
              </span>
              {(() => {
                const partners: { key: string; render: (active: boolean) => React.ReactNode }[] = [
                  // Ordre d'importance : notoriété de l'enseigne auprès des clients.
                  { key: "jd sports", render: (a) => <img src={partnerJdSports} alt="JD Sports" className={`h-7 md:h-10 w-auto object-contain logo-invert shrink-0 transition-opacity ${a ? "opacity-100" : "opacity-50 hover:opacity-100"}`} /> },
                  { key: "snipes", render: (a) => <img src={partnerSnipes} alt="Snipes" className={`h-8 md:h-12 w-auto object-contain logo-invert shrink-0 transition-opacity ${a ? "opacity-100" : "opacity-50 hover:opacity-100"}`} /> },
                  { key: "kappa", render: (a) => <img src={partnerKappa} alt="Kappa" className={`h-7 md:h-11 w-auto object-contain logo-invert shrink-0 transition-opacity ${a ? "opacity-100" : "opacity-50 hover:opacity-100"}`} /> },
                  { key: "planetfoot", render: (a) => <img src={partnerPlanetFoot} alt="PlanetFoot" className={`h-4 md:h-6 w-auto object-contain logo-invert shrink-0 transition-opacity ${a ? "opacity-100" : "opacity-50 hover:opacity-100"}`} /> },
                  { key: "sport-outlet", render: (a) => <img src={partnerSportOutlet} alt="Sport Outlet" className={`h-5 md:h-8 w-auto object-contain logo-invert shrink-0 transition-opacity ${a ? "opacity-100" : "opacity-50 hover:opacity-100"}`} /> },
                  { key: "sneakin", render: (a) => <img src={partnerSneakin} alt="Sneakin" className={`h-6 md:h-9 w-auto object-contain logo-invert shrink-0 transition-opacity ${a ? "opacity-100" : "opacity-50 hover:opacity-100"}`} /> },
                  { key: "sport is good", render: (a) => <img src={partnerSportIsGood} alt="Sport Is Good" className={`h-5 md:h-8 w-auto object-contain shrink-0 transition-opacity ${a ? "opacity-100" : "opacity-50 hover:opacity-100"}`} /> },
                  { key: "training fit", render: (a) => <span className={`font-display text-[11px] md:text-[15px] tracking-[0.16em] md:tracking-[0.18em] whitespace-nowrap shrink-0 transition-colors ${a ? "text-foreground" : "text-foreground/50 hover:text-foreground"}`}>TRAINING FIT</span> },
                  { key: "basket center", render: (a) => <img src={partnerBasketCenter} alt="Basket Center" className={`h-6 md:h-9 w-auto object-contain shrink-0 transition-opacity ${a ? "opacity-100" : "opacity-50 hover:opacity-100"}`} /> },
                  { key: "atmosfera", render: (a) => <img src={partnerAtmosfera} alt="Atmosfera Sport" className={`h-5 md:h-7 w-auto object-contain logo-invert shrink-0 transition-opacity ${a ? "opacity-100" : "opacity-50 hover:opacity-100"}`} /> },
                  { key: "direct running", render: (a) => (
                    <span className={`shrink-0 transition-opacity ${a ? "opacity-100" : "opacity-50 hover:opacity-100"}`}>
                      <img src={partnerDirectRunning} alt="Direct Running" className="h-5 md:h-8 w-auto object-contain dark:hidden" />
                      <img src={partnerDirectRunningDark} alt="Direct Running" className="h-5 md:h-8 w-auto object-contain hidden dark:block" />
                    </span>
                  ) },
                  { key: "sneakids", render: (a) => <img src={partnerSneakids} alt="Sneakids" className={`h-8 md:h-11 w-auto object-contain logo-invert shrink-0 transition-opacity ${a ? "opacity-100" : "opacity-50 hover:opacity-100"}`} /> },
                  { key: "foot store", render: (a) => <img src={partnerFootStore} alt="Foot Store" className={`h-7 md:h-10 w-auto object-contain rounded-sm shrink-0 transition-opacity ${a ? "opacity-100" : "opacity-50 hover:opacity-100"}`} /> },
                ];
                // Nouveaux partenaires (ajoutés au catalogue automatiquement) : affichés en texte,
                // sans devoir modifier le code à chaque nouvelle acceptation.
                const counts = new Map<string, number>();
                for (const d of allDeals) {
                  const name = (d.merchant || "").replace(/\s+(FR|EU|France)$/i, "").trim();
                  if (name) counts.set(name, (counts.get(name) || 0) + 1);
                }
                const extras = [...counts.entries()]
                  .filter(([name, n]) => n >= 20 && !partners.some((p) => matchesMerchant({ source: "", merchant: name }, p.key)))
                  .sort((a, b) => b[1] - a[1])
                  .map(([name]) => ({
                    key: name.toLowerCase(),
                    render: (a: boolean) => <span className={`font-display text-[11px] md:text-[15px] tracking-[0.16em] md:tracking-[0.18em] whitespace-nowrap shrink-0 transition-colors ${a ? "text-foreground" : "text-foreground/50 hover:text-foreground"}`}>{name.toUpperCase()}</span>,
                  }));
                partners.push(...extras);
                // PlanetFoot : logo affiché seulement quand ses offres sont au catalogue.
                // Nouveaux partenaires : logo affiché seulement quand leurs offres sont au catalogue.
                // Kappa : boutique verrouillée le 11/12/2026, offres retirées tant qu'elle est fermée.
                const AVEC_OFFRES: Record<string, string> = { kappa: "Kappa", planetfoot: "PlanetFoot", "jd sports": "JD Sports", "direct running": "Direct Running", atmosfera: "Atmosfera Sport", "basket center": "Basket Center", sneakids: "Sneakids", "foot store": "Foot Store" };
                const visibles = partners.filter((p) => !AVEC_OFFRES[p.key] || (counts.get(AVEC_OFFRES[p.key]) || 0) > 0);
                return visibles.map((p, i) => {
                  const active = merchant === p.key;
                  return (
                    <React.Fragment key={p.key}>
                      {i > 0 && <span className="text-foreground/15 text-xs shrink-0">×</span>}
                      <button
                        type="button"
                        onClick={() => setMerchant(active ? null : p.key)}
                        aria-pressed={active}
                        title={active ? "Retirer le filtre" : `Filtrer par ${p.key}`}
                        className={`shrink-0 flex items-center transition-all ${active ? "scale-105" : ""}`}
                      >
                        {p.render(active)}
                      </button>
                    </React.Fragment>
                  );
                });
              })()}
              {merchant && (
                <button
                  onClick={() => setMerchant(null)}
                  className="text-[10px] font-body uppercase tracking-wider text-foreground/50 hover:text-foreground underline underline-offset-2 whitespace-nowrap shrink-0 ml-2"
                >
                  Effacer
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Gender bar - always visible */}
      <div className="border-b border-foreground/6 bg-muted/30">
        <div className="container mx-auto px-4 flex items-center justify-center gap-6 h-9">
          {genderTabs.map((tab) => (
            <button
              key={tab.key}
              onClick={() => handleGenderClick(tab.key)}
              className={`text-[10px] font-display uppercase tracking-[0.2em] transition-colors ${
                gender === tab.key
                  ? "text-foreground"
                  : "text-foreground/35 hover:text-foreground/70"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Main nav */}
      <div className="container mx-auto px-4">
        <div className={`flex items-center justify-between transition-all duration-300 ${
          scrolled ? "h-12 md:h-16" : "h-14 md:h-24"
        }`}>
          <button className="md:hidden p-2 -ml-2" onClick={() => setMenuOpen(!menuOpen)}>
            {menuOpen ? <X className="w-5 h-5" strokeWidth={1.5} /> : <Menu className="w-5 h-5" strokeWidth={1.5} />}
          </button>

          <Link to="/" className="flex-shrink-0">
            <img
              src={logo}
              alt="GOLDEALS CLUB"
              className={`transition-all duration-300 w-auto logo-invert ${
                scrolled ? "h-12 md:h-28" : "h-16 md:h-44"
              }`}
            />
          </Link>

          <nav className="hidden md:flex items-center gap-6">
            {navLinks.map((link) => (
              <Link
                key={link.to}
                to={link.to}
                className="text-[11px] font-display uppercase tracking-[0.15em] text-foreground/60 hover:text-foreground transition-colors"
              >
                {link.label}
              </Link>
            ))}
          </nav>

          <div className="flex items-center gap-1 md:gap-3 flex-shrink-0">
            <ThemeToggle />
            <button onClick={() => setSearchOpen(true)} className="p-1.5 md:p-2">
              <Search className="w-4 h-4 text-foreground/60 hover:text-foreground transition-colors" strokeWidth={1.5} />
            </button>

            <Link to="/favorites" className="p-1.5 md:p-2 relative">
              <Heart className="w-4 h-4 text-foreground/60 hover:text-foreground transition-colors" strokeWidth={1.5} />
              {favorites.size > 0 && (
                <span className="absolute -top-0.5 -right-0.5 w-4 h-4 bg-primary text-primary-foreground text-[8px] font-body flex items-center justify-center rounded-full">
                  {favorites.size}
                </span>
              )}
            </Link>

            {user ? (
              <>
                {/* Alertes e-mail masquées tant que daily-alerts n'envoie rien (voir supabase/functions/daily-alerts). */}
                {ALERTES_EMAIL_ACTIVES && <AlertPreferences />}
                {isAdmin && (
                  <Link to="/admin" className="p-1.5 md:p-2" title="Dashboard admin">
                    <TrendingUp className="w-4 h-4 text-foreground/60 hover:text-foreground transition-colors" strokeWidth={1.5} />
                  </Link>
                )}
                <Link to="/profile" className="p-1.5 md:p-2" title="Mon compte">
                  <User className="w-4 h-4 text-foreground/60 hover:text-foreground transition-colors" strokeWidth={1.5} />
                </Link>
              </>
            ) : (
              <Link to="/auth" state={{ from: location.pathname }} className="p-2" title="Se connecter">
                <User className="w-4 h-4 text-foreground/60 hover:text-foreground transition-colors" strokeWidth={1.5} />
              </Link>
            )}

            <div className="hidden md:flex items-center gap-1 border-l border-foreground/10 pl-3 ml-1">
              {languages.map((l) => (
                <button
                  key={l.code}
                  onClick={() => setLang(l.code)}
                  className={`text-[10px] font-display uppercase tracking-wider px-1.5 py-1 transition-colors ${
                    lang === l.code ? "text-foreground" : "text-foreground/30 hover:text-foreground/60"
                  }`}
                >
                  {l.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <SearchOverlay open={searchOpen} onClose={() => setSearchOpen(false)} />
      </div>

      {/* Mobile menu */}
      {menuOpen && (
        <div className="md:hidden border-t border-foreground/8 bg-background animate-fade-in">
          <nav className="container mx-auto px-4 py-3 flex flex-col gap-1">
            {navLinks.map((link) => (
              <Link
                key={link.to}
                to={link.to}
                onClick={() => setMenuOpen(false)}
                className="text-xs font-display uppercase tracking-[0.15em] text-foreground/60 hover:text-foreground py-2.5 border-b border-foreground/5 last:border-0"
              >
                {link.label}
              </Link>
            ))}
            {/* Install app button - always visible */}
            {!isStandalone && (
              canInstall ? (
                <button
                  onClick={async () => {
                    await install();
                    setMenuOpen(false);
                  }}
                  className="flex items-center gap-2 text-xs font-display uppercase tracking-[0.15em] text-primary py-2.5 border-b border-foreground/5"
                >
                  <Download className="w-3.5 h-3.5" />
                  {t.installApp}
                </button>
              ) : (
                <Link
                  to="/install"
                  onClick={() => setMenuOpen(false)}
                  className="flex items-center gap-2 text-xs font-display uppercase tracking-[0.15em] text-primary py-2.5 border-b border-foreground/5"
                >
                  <Download className="w-3.5 h-3.5" />
                  {t.installApp}
                </Link>
              )
            )}
            {/* Mobile language selector */}
            <div className="flex items-center justify-center gap-2 mt-2 pt-2 border-t border-foreground/5">
              {languages.map((l) => (
                <button
                  key={l.code}
                  onClick={() => setLang(l.code)}
                  className={`text-[10px] font-display uppercase tracking-wider px-2 py-1 transition-colors ${
                    lang === l.code ? "text-foreground" : "text-foreground/30 hover:text-foreground/60"
                  }`}
                >
                  {l.label}
                </button>
              ))}
            </div>
          </nav>
        </div>
      )}
      {!isHomePage && (
        // La rangée des marques se replie au défilement pour laisser la place aux offres.
        <div className={`transition-all duration-300 overflow-hidden ${scrolled ? "max-h-0 opacity-0" : "max-h-24 opacity-100"}`}>
          <BrandBanner deals={filteredDeals} />
        </div>
      )}
    </header>
  );
};

export default Header;
