import { lazy, Suspense } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Navigate, Route, Routes, useLocation } from "react-router-dom";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { I18nProvider } from "@/lib/i18n";
import { FavoritesProvider } from "@/lib/favorites";
import { GenderProvider } from "@/lib/gender-context";
import { AuthProvider } from "@/lib/auth-context";
import { CompareProvider } from "./components/CompareDrawer";
import { VotesProvider } from "@/hooks/use-deal-votes";
import { ConsentProvider } from "@/lib/cookie-consent";
import CookieBanner from "./components/CookieBanner";
import OnboardingModal from "./components/OnboardingModal";
import Index from "./pages/Index";
import CategoryPage from "./pages/CategoryPage";
import DealPage from "./pages/DealPage";
import FavoritesPage from "./pages/FavoritesPage";
import TrendsPage from "./pages/TrendsPage";
import SellersPage from "./pages/SellersPage";
import BrandPage from "./pages/BrandPage";
import SearchPage from "./pages/SearchPage";
import BoutiquePage from "./pages/BoutiquePage";
import ScrollToTop from "./components/ScrollToTop";
import NewDealNotifier from "./components/NewDealNotifier";
import NotFound from "./pages/NotFound";
import { Analytics } from "@vercel/analytics/react";





import SelectionPage from "./pages/SelectionPage";
import VideoPage from "./pages/VideoPage";
// Pages rarement visitées (administration, pages légales, compte…) : chargées à la demande,
// pour alléger le code que télécharge chaque visiteur sur mobile (17/12/2026).
const AuthPage = lazy(() => import("./pages/AuthPage"));
const ResetPasswordPage = lazy(() => import("./pages/ResetPasswordPage"));
const AboutPage = lazy(() => import("./pages/AboutPage"));
const ContactPage = lazy(() => import("./pages/ContactPage"));
const PrivacyPage = lazy(() => import("./pages/PrivacyPage"));
const MentionsLegalesPage = lazy(() => import("./pages/MentionsLegalesPage"));
const TermsPage = lazy(() => import("./pages/TermsPage"));
const ProfilePage = lazy(() => import("./pages/ProfilePage"));
const AdminDashboard = lazy(() => import("./pages/AdminDashboard"));
const AdminKpiPage = lazy(() => import("./pages/AdminKpiPage"));
const AdminVideosPage = lazy(() => import("./pages/AdminVideosPage"));
const AdminVideoHistoryPage = lazy(() => import("./pages/AdminVideoHistoryPage"));
const AdminVideoQAPage = lazy(() => import("./pages/AdminVideoQAPage"));
const AdminCardsQAPage = lazy(() => import("./pages/AdminCardsQAPage"));
const AdminBadgeQAPage = lazy(() => import("./pages/AdminBadgeQAPage"));
const AdminStylePreviewQAPage = lazy(() => import("./pages/AdminStylePreviewQAPage"));
const AdminStylesPage = lazy(() => import("./pages/AdminStylesPage"));
const InstallPage = lazy(() => import("./pages/InstallPage"));
const MediaKitPage = lazy(() => import("./pages/MediaKitPage"));
const OAuthConsent = lazy(() => import("./pages/OAuthConsent"));
const LuxePage = lazy(() => import("./pages/LuxePage"));
const WorldCup2026Page = lazy(() => import("./pages/WorldCup2026Page"));

import InstallBanner from "./components/InstallBanner";
import UpdateBanner from "./components/UpdateBanner";

const queryClient = new QueryClient();

const GlobalOverlays = () => {
  const { pathname } = useLocation();
  const isAdminRoute = pathname.startsWith("/admin");
  // Vitrine Luxe : rien du site courant (nouvelles offres, personnalisation des marques).
  const isLuxe = pathname === "/luxe" || pathname.startsWith("/luxe/");

  return (
    <>
      {!isLuxe && <NewDealNotifier />}
      {!isAdminRoute ? (
        <>
          {!isLuxe && <OnboardingModal />}
          <InstallBanner />
          <UpdateBanner />
          <CookieBanner />
        </>
      ) : null}
    </>
  );
};

const App = () => (
  <QueryClientProvider client={queryClient}>
    <AuthProvider>
      <I18nProvider>
        <FavoritesProvider>
          <GenderProvider>
          <CompareProvider>
          <VotesProvider>
          <ConsentProvider>
          <TooltipProvider>
            <Toaster />
            <Sonner />
            <BrowserRouter>
              <ScrollToTop />
              <Suspense fallback={<div className="min-h-screen bg-background" />}>
              <Routes>
                <Route path="/" element={<Index />} />
                <Route path="/category/:slug" element={<CategoryPage />} />
                <Route path="/deal/:id" element={<DealPage />} />
                <Route path="/favorites" element={<FavoritesPage />} />
                <Route path="/trends" element={<TrendsPage />} />
                <Route path="/sellers" element={<SellersPage />} />
                <Route path="/brand/:brand" element={<BrandPage />} />
                <Route path="/luxe" element={<LuxePage />} />
                <Route path="/recherche" element={<SearchPage />} />
                <Route path="/boutique/:slug" element={<BoutiquePage />} />
                <Route path="/auth" element={<AuthPage />} />
                <Route path="/profile" element={<ProfilePage />} />
                <Route path="/reset-password" element={<ResetPasswordPage />} />
                <Route path="/about" element={<AboutPage />} />
                <Route path="/contact" element={<ContactPage />} />
                <Route path="/privacy" element={<PrivacyPage />} />
                <Route path="/terms" element={<TermsPage />} />
                <Route path="/mentions-legales" element={<MentionsLegalesPage />} />
                <Route path="/admin" element={<AdminKpiPage />} />
                <Route path="/admin/ancien" element={<AdminDashboard />} />
                <Route path="/admin/video" element={<Navigate to="/admin/videos" replace />} />
                <Route path="/admin/videos" element={<AdminVideosPage />} />
                <Route path="/admin/styles" element={<AdminStylesPage />} />

                <Route path="/admin/video/historique" element={<AdminVideoHistoryPage />} />
                <Route path="/admin/video-qa" element={<AdminVideoQAPage />} />
                <Route path="/admin/cards-qa" element={<AdminCardsQAPage />} />
                <Route path="/admin/badge-qa" element={<AdminBadgeQAPage />} />
                <Route path="/admin/style-preview-qa" element={<AdminStylePreviewQAPage />} />


                <Route path="/install" element={<InstallPage />} />
                <Route path="/codes-promo" element={<Navigate to="/" replace />} />
                <Route path="/media-kit" element={<MediaKitPage />} />
                <Route path="/.lovable/oauth/consent" element={<OAuthConsent />} />

                <Route path="/coupe-du-monde-2026" element={<WorldCup2026Page />} />
                {/* Sélections « Idées cadeaux » et « Soldes » (src/lib/selections.js) */}
                <Route path="/cadeaux" element={<SelectionPage />} />
                <Route path="/cadeaux/:sous" element={<SelectionPage />} />
                <Route path="/soldes" element={<SelectionPage />} />
                <Route path="/soldes/:sous" element={<SelectionPage />} />
                <Route path="/video" element={<VideoPage />} />
                <Route path="/video/:theme" element={<VideoPage />} />
                <Route path="*" element={<NotFound />} />
              </Routes>
              </Suspense>
              <GlobalOverlays />
            </BrowserRouter>
            {/* Mesure d'audience Vercel (sans cookie) — consultable dans Vercel > Analytics */}
            <Analytics />
          </TooltipProvider>
          </ConsentProvider>
          </VotesProvider>
          </CompareProvider>
          </GenderProvider>
        </FavoritesProvider>
      </I18nProvider>
    </AuthProvider>
  </QueryClientProvider>
);

export default App;
