import React, { useState, useEffect, useRef } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Search, Heart, Menu, X, RefreshCw, User, TrendingUp, Download } from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import { useI18n, Lang } from "@/lib/i18n";
import { useFavorites } from "@/lib/favorites";
import { useGender, matchesMerchant } from "@/lib/gender-context";
import { lienBoutique, slugBoutique } from "@/lib/boutiques";
import { ouvrirPersonnalisation } from "@/lib/preferences";
import type { Gender } from "@/lib/data";
import { getLastUpdatedDate } from "@/lib/data";
import logo from "@/assets/logo.png";
import logoMobile from "@/assets/logo-mobile.png";
import partnerSnipes from "@/assets/partner-snipes.svg";
import partnerPuma from "@/assets/partner-puma.svg";
import partnerSuperdry from "@/assets/partner-superdry.svg";
import partnerTrainingFit from "@/assets/partner-trainingfit.svg";
import partnerDressInn from "@/assets/partner-dressinn.svg";
import partnerRunnerInn from "@/assets/partner-runnerinn.svg";
import partnerGoalInn from "@/assets/partner-goalinn.svg";
import partnerTrainInn from "@/assets/partner-traininn.svg";
import partnerKidInn from "@/assets/partner-kidinn.svg";
import partnerTrekkInn from "@/assets/partner-trekkinn.svg";
import partnerXtremeInn from "@/assets/partner-xtremeinn.svg";
import partnerSnowInn from "@/assets/partner-snowinn.svg";
import partnerWilson from "@/assets/partner-wilson.svg";
import partnerHandballStore from "@/assets/partner-handballstore.svg";
import partnerDirectVolley from "@/assets/partner-directvolley.svg";
import partnerDrMartens from "@/assets/partner-drmartens.svg";
import partnerAllSaints from "@/assets/partner-allsaints.png";
import partnerSarenza from "@/assets/partner-sarenza.svg";
import partnerSalomon from "@/assets/partner-salomon.svg";
import partnerKappa from "@/assets/partner-kappa.png";
import partnerSneakin from "@/assets/partner-sneakin.svg";
import partnerSportOutlet from "@/assets/partner-sportoutlet.svg";
import partnerSportIsGood from "@/assets/partner-sportisgood.svg";
import partnerPlanetFoot from "@/assets/partner-planetfoot.png";
import partnerJdSports from "@/assets/partner-jdsports.png";
import partnerDirectRunning from "@/assets/partner-directrunning.svg";
import partnerAtmosfera from "@/assets/partner-atmosferasport.png";
import partnerBasketCenter from "@/assets/partner-basketcenter.svg";
import partnerSneakids from "@/assets/partner-sneakids.svg";
import partnerGeographicalNorway from "@/assets/partner-geographicalnorway.png";
import partnerKaporal from "@/assets/partner-kaporal.png";
import partnerDeeluxe from "@/assets/partner-deeluxe.svg";
import partnerFootStore from "@/assets/partner-foot-store.svg";
import partnerBlueTomato from "@/assets/partner-bluetomato.png";
import BrandBanner from "@/components/BrandBanner";
import Defilant from "@/components/Defilant";
import { EVT_PREPARER_DEFILEMENT } from "@/lib/defilement";
import SearchOverlay from "@/components/SearchOverlay";
import { BarreAnnonceSoldes } from "@/components/soldes/SoldesAccueil";
import { suivreOffresMoment } from "@/lib/offres-moment";
import { nombreFr, useCompteurCatalogue } from "@/lib/compteur-catalogue";

/** Menu téléphone : nombre réel d'offres à côté de « Toutes les offres » (rien tant que le catalogue charge). */
function CompteurMenu() {
  const c = useCompteurCatalogue();
  const { lang } = useI18n();
  if (!c) return null;
  return <span className="font-body font-normal normal-case tracking-normal text-[12px] text-foreground/70 tabular-nums">{nombreFr(c.offres, lang)}</span>;
}
import { useCampagne } from "@/lib/campagne";
import AlertPreferences from "@/components/AlertPreferences";
import { ALERTES_EMAIL_ACTIVES } from "@/lib/fonctionnalites";
import { format } from "date-fns";
import { fr } from "date-fns/locale";
import { useAdmin } from "@/hooks/use-admin";
import ThemeToggle from "@/components/ThemeToggle";
import { useInstallPrompt } from "@/hooks/use-install-prompt";
import TelegramJoin from "@/components/TelegramJoin";
import { MARQUES_PREMIUM_VISIBLES, useOffresPremium } from "@/lib/premium";

const languages: { code: Lang; label: string }[] = [
  { code: "fr", label: "FR" },
  { code: "en", label: "EN" },
  { code: "es", label: "ES" },
];

const Header = () => {
  const { t, lang, setLang } = useI18n();
  const { favorites } = useFavorites();
  const { gender, setGender, merchant, setMerchant, filteredDeals, allDeals } = useGender();
  // Marques premium (HUGO BOSS…) : lien vers leur page dédiée, pas de filtre du catalogue courant.
  const { offres: offresPremium } = useOffresPremium();
  const { user, signOut } = useAuth();
  const { isAdmin } = useAdmin();
  const { canInstall, isIos, isMobile, isStandalone, install } = useInstallPrompt();
  const location = useLocation();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  // En-tête masqué quand on descend (plus de place pour les articles), réaffiché dès qu'on remonte.
  const [masque, setMasque] = useState(false);
  // Hauteur visible de l'en-tête, partagée en variable CSS (--haut-entete) : la barre de filtres
  // collante se place juste dessous et glisse en même temps que l'en-tête (même durée de 300 ms),
  // sans suivre sa position image par image (elle « traînait » derrière sur mobile).
  const enteteRef = useRef<HTMLElement>(null);
  useEffect(() => {
    // Le repli de l'en-tête (bandeaux du haut) change la hauteur de la page : le navigateur
    // décale alors le défilement tout seul, ce qui ressemblait à une remontée et faisait
    // réapparaître l'en-tête en pleine descente (la barre « traînait » sur mobile). On ignore
    // donc les mouvements pendant que l'en-tête change de taille ou vient de basculer, et il
    // faut remonter franchement (40 px) pour le réafficher.
    let masqueActuel = false;
    let haut = window.scrollY;
    let bas = window.scrollY;
    let verrou = 0;
    let raf = 0;
    const basculer = (m: boolean) => {
      masqueActuel = m;
      setMasque(m);
      verrou = Math.max(verrou, performance.now() + 450);
      haut = bas = window.scrollY;
    };
    const ro = new ResizeObserver(() => { verrou = Math.max(verrou, performance.now() + 450); haut = bas = window.scrollY; });
    if (enteteRef.current) ro.observe(enteteRef.current);
    const onScroll = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const y = window.scrollY;
        // Tout en haut de la page seulement : en se repliant, l'en-tête raccourcit la page
        // d'environ 140 px et le navigateur ramène le défilement de ~360 à ~220 px. Avec un
        // seuil à 300 px, ce recul le faisait réapparaître en début de descente.
        if (y < 120) {
          if (masqueActuel) basculer(false);
          haut = bas = y;
          return;
        }
        if (performance.now() < verrou) { haut = bas = y; return; }
        haut = Math.max(haut, y);
        bas = Math.min(bas, y);
        if (!masqueActuel && y - bas > 12) basculer(true);
        else if (masqueActuel && haut - y > 40) basculer(false);
      });
    };
    // Défilement programmé vers une section (bouton « Activer mon alerte soldes ») : barre du logo
    // affichée et figée le temps du trajet, pour que la cible ne soit ni décalée ni cachée à l'arrivée.
    const preparer = () => { basculer(false); verrou = performance.now() + 1900; };
    window.addEventListener(EVT_PREPARER_DEFILEMENT, preparer);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => { window.removeEventListener("scroll", onScroll); window.removeEventListener(EVT_PREPARER_DEFILEMENT, preparer); cancelAnimationFrame(raf); ro.disconnect(); };
  }, []);

  useEffect(() => {
    const h = enteteRef.current;
    if (!h) return;
    const cache = masque && !menuOpen && !searchOpen;
    const maj = () => document.documentElement.style.setProperty("--haut-entete", cache ? "0px" : `${h.offsetHeight}px`);
    maj();
    const ro = new ResizeObserver(maj);
    ro.observe(h);
    return () => ro.disconnect();
  }, [masque, menuOpen, searchOpen]);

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
    const replier = () => setScrolled(true);
    window.addEventListener(EVT_PREPARER_DEFILEMENT, replier);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => { window.removeEventListener("scroll", onScroll); window.removeEventListener(EVT_PREPARER_DEFILEMENT, replier); };
  }, []);

  const isHomePage = location.pathname === "/" || location.pathname === "/index";
  // Page Soldes (destination des pubs) : en-tête allégé — pas de rangée des marques, pas de barre d'annonce,
  // et au téléphone ni barre de genre ni champ de recherche (la loupe reste dans la barre).
  const pageSoldes = location.pathname === "/soldes" || location.pathname.startsWith("/soldes/");
  // Accueil avant l'ouverture : la devanture porte déjà le bouton d'alerte → au téléphone, pas de barre
  // d'annonce en double (et pas de barre de genre sous 360 px), pour que ce bouton tienne au premier écran.
  const campagne = useCampagne();
  const accueilAvant = isHomePage && campagne?.phase === "avant";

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
    // Accès permanent au catalogue complet (/category/all), juste après l'accueil, un peu plus affirmé.
    { to: "/category/all", label: t.allOffers, principal: true },
    { to: "/category/sneakers", label: t.sneakers },
    { to: "/category/vestes", label: t.jackets },
    { to: "/category/hoodies", label: t.hoodies },
    // Lien de saison : idées cadeaux jusqu'au 24 décembre, soldes le reste de l'année.
    (() => { const n = new Date(); return n.getMonth() === 11 && n.getDate() <= 24 ? { to: "/cadeaux", label: "Idées cadeaux" } : { to: "/soldes", label: "Soldes" }; })(),
    { to: "/trends", label: t.trends },
  ];


  return (
    <header ref={enteteRef} className={`sticky top-0 z-50 bg-background border-b border-foreground/8 will-change-transform transition-transform duration-300 ${
      // Le logo dépasse un peu sous l'en-tête : on le fait sortir entièrement, et sans capter les clics.
      masque && !menuOpen && !searchOpen ? "-translate-y-[calc(100%+4rem)] pointer-events-none" : ""
    }`}>
      {/* Collapsible top bars */}
      <div
        className={`transition-all duration-300 overflow-hidden ${
          scrolled ? "max-h-0 opacity-0" : "max-h-56 opacity-100"
        }`}
      >
        {/* Campagne soldes : annonce selon la phase (rien hors campagne) */}
        {/* Page Soldes : l'annonce est déjà le sujet de la page (en-tête plus court pour les visiteurs des pubs) */}
        {!pageSoldes && (accueilAvant ? <div className="hidden md:block"><BarreAnnonceSoldes /></div> : <BarreAnnonceSoldes />)}
        {/* Update date bar */}
        {/* Barre toujours présente (hauteur réservée) : elle apparaissait quand le catalogue arrivait et
            poussait toute la page de 25 px (décalage CLS 0,55 sur ordinateur, 02/01/2027). */}
        {(
          <div className="hidden md:block bg-primary/5 border-b border-foreground/6">
            <div className="container mx-auto px-4 flex items-center justify-center gap-1.5 h-6">
              <RefreshCw className="w-3 h-3 text-foreground/40" />
              <span className="text-[10px] font-body text-foreground/70">
                {getLastUpdatedDate()
                  ? <>Offres actualisées le {format(new Date(getLastUpdatedDate()), "d MMM yyyy 'à' HH'h'mm", { locale: fr })}</>
                  : "Offres actualisées chaque nuit"}
              </span>
              <span className="text-foreground/20 text-[10px] mx-1">·</span>
              <TelegramJoin variant="bar" />
            </div>
          </div>
        )}
        {/* Partner bar — clickable merchant filters */}
        <div className="border-b border-foreground/6 bg-background">
          {/* Une seule rangée de logos qui défile en continu (ordinateur et téléphone), avec son titre et l'aide au filtre.
              Elle s'arrête au survol, au toucher ou au clavier, le temps de choisir une boutique. */}
          <div className="container mx-auto px-4 pt-1.5 pb-2 flex flex-col md:flex-row md:items-center gap-1 md:gap-4">
            <p className="shrink-0 md:w-52 text-center md:text-left min-[360px]:whitespace-nowrap md:whitespace-normal leading-none md:leading-tight">
              <span className="text-[10.5px] md:text-[10px] font-display uppercase tracking-[0.1em] md:tracking-[0.2em] text-foreground/85 md:block">Nos boutiques partenaires</span>
              <span className="md:hidden text-[11px] font-body text-foreground/75"> · touchez <span className="max-[359px]:hidden">un logo </span>pour filtrer</span>
              <span className="hidden md:block text-[10px] font-body text-foreground/70 mt-1">Cliquez sur un logo pour voir ses offres</span>
            </p>
            <Defilant label="Nos boutiques partenaires" className="w-full min-w-0 gap-x-2 [mask-image:linear-gradient(90deg,transparent,#000_4%,#000_96%,transparent)]"
              classeRang="flex gap-x-2 items-center"
              items={(() => {
                // Logos partenaires : tous dans une tuile blanche de même taille, en couleurs
                // d'origine (pas d'atténuation ni d'inversion en mode sombre). Filtre actif : bordure.
                // Cases de même taille, sans fond (couleurs d'origine sur le fond du site) ; en mode
                // sombre seulement, fond blanc pour que les logos noirs restent visibles.
                const tuile = (actif: boolean) =>
                  `h-8 w-[80px] md:h-9 md:w-[96px] px-1.5 py-0.5 dark:bg-white rounded-sm border flex items-center justify-center shrink-0 transition-colors ${
                    actif ? "border-foreground" : "border-transparent hover:border-foreground/20"
                  }`;
                const logo = (src: string, alt: string) => (a: boolean) => (
                  <span className={tuile(a)}><img src={src} alt={alt} decoding="async" className="max-h-full max-w-full object-contain" /></span>
                );
                const texte = (nom: string) => (a: boolean) => (
                  <span className={tuile(a)}>
                    <span className="font-display text-[8px] md:text-[10px] tracking-[0.1em] leading-tight text-black text-center">{nom}</span>
                  </span>
                );
                const partners: { key: string; render: (active: boolean) => React.ReactNode }[] = [
                  // Ordre d'importance : notoriété de l'enseigne auprès des clients.
                  { key: "jd sports", render: logo(partnerJdSports, "JD Sports") },
                  { key: "snipes", render: logo(partnerSnipes, "Snipes") },
                  { key: "puma", render: logo(partnerPuma, "Puma") },
                  { key: "superdry", render: logo(partnerSuperdry, "Superdry") },
                  { key: "sarenza", render: logo(partnerSarenza, "Sarenza") },
                  { key: "salomon", render: logo(partnerSalomon, "Salomon") },
                  { key: "dr. martens", render: logo(partnerDrMartens, "Dr. Martens") },
                  { key: "allsaints", render: logo(partnerAllSaints, "AllSaints") },
                  { key: "kappa", render: logo(partnerKappa, "Kappa") },
                  { key: "planetfoot", render: logo(partnerPlanetFoot, "PlanetFoot") },
                  { key: "blue tomato", render: logo(partnerBlueTomato, "Blue Tomato") },
                  { key: "sport-outlet", render: logo(partnerSportOutlet, "Sport Outlet") },
                  { key: "sneakin", render: logo(partnerSneakin, "Sneakin") },
                  { key: "sport is good", render: logo(partnerSportIsGood, "Sport Is Good") },
                  { key: "training fit", render: logo(partnerTrainingFit, "Training Fit") },
                  { key: "basket center", render: logo(partnerBasketCenter, "Basket Center") },
                  { key: "atmosfera", render: logo(partnerAtmosfera, "Atmosfera Sport") },
                  { key: "direct running", render: logo(partnerDirectRunning, "Direct Running") },
                  { key: "sneakids", render: logo(partnerSneakids, "Sneakids") },
                  { key: "foot store", render: logo(partnerFootStore, "Foot Store") },
                  { key: "dressinn", render: logo(partnerDressInn, "DressInn") },
                  { key: "runnerinn", render: logo(partnerRunnerInn, "RunnerInn") },
                  { key: "goalinn", render: logo(partnerGoalInn, "GoalInn") },
                  { key: "traininn", render: logo(partnerTrainInn, "TrainInn") },
                  { key: "trekkinn", render: logo(partnerTrekkInn, "TrekkInn") },
                  { key: "snowinn", render: logo(partnerSnowInn, "SnowInn") },
                  { key: "kidinn", render: logo(partnerKidInn, "KidInn") },
                  { key: "xtremeinn", render: logo(partnerXtremeInn, "XtremeInn") },
                  { key: "wilson", render: logo(partnerWilson, "Wilson") },
                  { key: "handball store", render: logo(partnerHandballStore, "Handball Store") },
                  { key: "direct volley", render: logo(partnerDirectVolley, "Direct Volley") },
                  { key: "geographical norway", render: logo(partnerGeographicalNorway, "Geographical Norway") },
                  { key: "kaporal", render: logo(partnerKaporal, "Kaporal") },
                  { key: "deeluxe", render: logo(partnerDeeluxe, "Deeluxe") },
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
                    render: texte(name.toUpperCase()),
                  }));
                partners.push(...extras);
                // PlanetFoot : logo affiché seulement quand ses offres sont au catalogue.
                // Nouveaux partenaires : logo affiché seulement quand leurs offres sont au catalogue.
                // Kappa : boutique verrouillée le 11/12/2026, offres retirées tant qu'elle est fermée.
                // Sport Outlet : images du flux Awin cassées depuis le 15/12/2026 (passage de la
                // boutique sur Shopify), offres retirées chaque nuit tant que le flux n'est pas réparé.
                const AVEC_OFFRES: Record<string, string> = { kappa: "Kappa", "sport-outlet": "Sport Outlet", planetfoot: "PlanetFoot", "jd sports": "JD Sports", "direct running": "Direct Running", atmosfera: "Atmosfera Sport", "basket center": "Basket Center", sneakids: "Sneakids", "foot store": "Foot Store", "blue tomato": "Blue Tomato", puma: "Puma", superdry: "Superdry", "training fit": "Training Fit", dressinn: "DressInn", runnerinn: "RunnerInn", goalinn: "GoalInn", traininn: "TrainInn", trekkinn: "TrekkInn", snowinn: "SnowInn", kidinn: "KidInn", xtremeinn: "XtremeInn", wilson: "Wilson", "geographical norway": "Geographical Norway", kaporal: "Kaporal", deeluxe: "Deeluxe", "handball store": "Handball Store", "direct volley": "Direct Volley", "dr. martens": "Dr. Martens", allsaints: "AllSaints", sarenza: "Sarenza", salomon: "Salomon" };
                const visibles = partners.filter((p) => !AVEC_OFFRES[p.key] || (counts.get(AVEC_OFFRES[p.key]) || 0) > 0);
                // Marques premium : affichées seulement quand leur sélection est en ligne ; le clic
                // ouvre leur page sobre (/brand/hugo-boss), à l'écart des bons plans de tous les jours.
                const premium = MARQUES_PREMIUM_VISIBLES.filter((m) => offresPremium.some((o) => o.premium === m.slug)).map((m) => (
                  <Link key={`premium-${m.slug}`} to={`/brand/${m.slug}`} title={`Sélection ${m.nom}`} className="shrink-0 flex items-center">
                    {texte(m.nom)(location.pathname === `/brand/${m.slug}`)}
                  </Link>
                ));
                // Chaque logo ouvre la page de la boutique (tout ce qu'elle vend, toutes marques),
                // avec une adresse partageable — et non plus un filtre invisible du catalogue.
                const boutiqueDe = (key: string) => {
                  for (const name of counts.keys()) if (matchesMerchant({ source: "", merchant: name }, key)) return name;
                  return null;
                };
                return [...premium, ...visibles.map((p) => {
                  const nomB = boutiqueDe(p.key);
                  const lien = nomB ? lienBoutique(nomB) : `/boutique/${slugBoutique(p.key)}`;
                  const active = location.pathname === lien;
                  return (
                    <Link key={p.key} to={lien} aria-current={active ? "page" : undefined}
                      title={`Les offres de ${nomB || p.key}`} aria-label={`Les offres de ${nomB || p.key}`}
                      className="shrink-0 flex items-center">
                      {p.render(active)}
                    </Link>
                  );
                })];
              })()} />
          </div>
        </div>
      </div>

      {/* Gender bar - toujours visible, sauf sur la page Soldes au téléphone (en-tête plus court) */}
      <div className={`border-b border-foreground/6 bg-muted/30 ${pageSoldes ? "hidden md:block" : accueilAvant ? "max-[359px]:hidden" : ""}`}>
        <div className="container mx-auto px-4 flex items-center justify-center gap-6 h-8">
          {genderTabs.map((tab) => (
            <button
              key={tab.key}
              onClick={() => handleGenderClick(tab.key)}
              className={`text-[10px] font-display uppercase tracking-[0.2em] transition-colors ${
                gender === tab.key
                  ? "text-foreground"
                  : "text-foreground/80 hover:text-foreground"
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
          scrolled ? "h-12 md:h-14" : "h-14 md:h-16"
        }`}>
          <button className="xl:hidden p-2 -ml-2" onClick={() => setMenuOpen(!menuOpen)} aria-label="Menu">
            {menuOpen ? <X className="w-5 h-5" strokeWidth={1.5} /> : <Menu className="w-5 h-5" strokeWidth={1.5} />}
          </button>

          {/* La zone cliquable du logo s'arrête à la rangée : le visuel déborde sans capter les clics voisins. */}
          <Link to="/" className={`flex-shrink-0 flex items-center transition-all duration-300 ${scrolled ? "h-12 md:h-14" : "h-14 md:h-16"}`} aria-label="GOLDEALS CLUB, accueil">
            {/* téléphone (30/12) : logo recadré sur le texte, environ deux fois plus lisible qu'avant */}
            <img
              src={logoMobile}
              alt="GOLDEALS CLUB"
              width={553}
              height={66}
              className={`md:hidden pointer-events-none transition-all duration-300 w-auto logo-invert ${scrolled ? "h-[13px]" : "h-[15px]"}`}
            />
            <img
              src={logo}
              alt=""
              aria-hidden="true"
              className={`hidden md:block pointer-events-none transition-all duration-300 w-auto logo-invert ${
                scrolled ? "h-12 md:h-24" : "h-16 md:h-32"
              }`}
            />
          </Link>

          <nav className="hidden xl:flex items-center gap-4 2xl:gap-6">
            {navLinks.map((link) => (
              <Link
                key={link.to}
                to={link.to}
                onClick={"principal" in link ? () => suivreOffresMoment("menu") : undefined}
                className={"principal" in link
                  ? "whitespace-nowrap text-[11px] font-display font-semibold uppercase tracking-[0.08em] xl:tracking-[0.15em] text-foreground underline decoration-[#D9A53F] decoration-2 underline-offset-[6px] hover:decoration-foreground transition-colors"
                  : "whitespace-nowrap text-[11px] font-display uppercase tracking-[0.08em] xl:tracking-[0.15em] text-foreground/70 hover:text-foreground transition-colors"}
              >
                {link.label}
              </Link>
            ))}
          </nav>

          <div className="flex items-center gap-1 md:gap-3 flex-shrink-0">
            {/* Ordinateur : champ de recherche visible en permanence ; téléphone : loupe (+ champ sous le logo) */}
            <button type="button" onClick={() => setSearchOpen(true)}
              className="hidden md:flex items-center gap-2 h-9 w-56 xl:w-44 2xl:w-80 px-3 border border-foreground/15 rounded-full bg-foreground/[0.03] hover:border-foreground/35 text-left font-body text-[12px] text-foreground/55 transition-colors"
              aria-label="Rechercher une marque, un modèle, une boutique">
              <Search className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
              <span className="truncate flex-1">Rechercher une marque, un modèle, une boutique…</span>
              <kbd className="hidden 2xl:inline text-[9px] border border-foreground/15 px-1 py-px rounded-sm text-foreground/40">Ctrl K</kbd>
            </button>
            <ThemeToggle />
            <button onClick={() => setSearchOpen(true)} className="md:hidden p-2" aria-label="Rechercher">
              <Search className="w-4 h-4 text-foreground/60 hover:text-foreground transition-colors" strokeWidth={1.5} />
            </button>

            <Link to="/favorites" className="p-2 md:p-2 relative" aria-label="Favoris">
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
        {/* Téléphone : accès direct à la recherche (le champ ouvre la recherche complète) */}
        {/* Grand champ de recherche du téléphone : masqué sur un écran court (la loupe de l'en-tête reste) */}
        <div className={`md:hidden overflow-hidden transition-all duration-300 [@media(max-height:760px)]:hidden ${scrolled || pageSoldes ? "max-h-0 opacity-0" : "max-h-20 opacity-100 pt-1.5 pb-2.5"}`}>
          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            className="w-full h-11 flex items-center gap-2.5 px-3.5 border border-foreground/15 rounded-full bg-foreground/[0.03] text-left font-body text-[13px] text-foreground/60"
            aria-label="Rechercher une marque, un modèle ou une boutique"
            tabIndex={scrolled ? -1 : 0}
          >
            <Search className="w-4 h-4 shrink-0 text-foreground/60" strokeWidth={1.75} />
            <span className="truncate">Rechercher une marque, un modèle, une boutique…</span>
          </button>
        </div>

        <SearchOverlay open={searchOpen} onClose={() => setSearchOpen(false)} />
      </div>

      {/* Mobile menu */}
      {menuOpen && (
        <div className="xl:hidden border-t border-foreground/8 bg-background animate-fade-in">
          <nav className="container mx-auto px-4 py-3 flex flex-col gap-1">
            {navLinks.map((link) => "principal" in link ? (
              <Link
                key={link.to}
                to={link.to}
                onClick={() => { setMenuOpen(false); suivreOffresMoment("menu_mobile"); }}
                className="flex items-center justify-between gap-3 text-xs font-display font-semibold uppercase tracking-[0.15em] text-foreground py-3 border-b border-foreground/5"
              >
                <span className="underline decoration-[#D9A53F] decoration-2 underline-offset-[5px]">{link.label}</span>
                <CompteurMenu />
              </Link>
            ) : (
              <Link
                key={link.to}
                to={link.to}
                onClick={() => setMenuOpen(false)}
                className="text-xs font-display uppercase tracking-[0.15em] text-foreground/75 hover:text-foreground py-2.5 border-b border-foreground/5 last:border-0"
              >
                {link.label}
              </Link>
            ))}
            <button type="button" onClick={() => { setMenuOpen(false); ouvrirPersonnalisation(); }}
              className="flex items-center gap-2 text-xs font-display uppercase tracking-[0.15em] text-foreground/70 hover:text-foreground py-2.5 border-b border-foreground/5 text-left">
              Personnaliser mes bons plans
            </button>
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
      {!isHomePage && !pageSoldes && (
        // La rangée des marques se replie au défilement pour laisser la place aux offres.
        // « Toutes les offres » au téléphone : rangées masquées, les premières offres montent d'autant (filtre « Marque » disponible).
        <div className={`transition-all duration-300 overflow-hidden ${location.pathname === "/category/all" ? "hidden md:block" : ""} ${scrolled ? "max-h-0 opacity-0" : "max-h-24 opacity-100"}`}>
          <BrandBanner deals={filteredDeals} />
        </div>
      )}
    </header>
  );
};

export default Header;
