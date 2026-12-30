import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { trackPageView, trackPageViewApresAccord } from "@/lib/track-pageview";
import { CONSENT_EVENT } from "@/lib/cookie-consent";
import { metaPageView } from "@/lib/meta-pixel";

const ScrollToTop = () => {
  const { pathname, search } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
    trackPageView(pathname + search);
    metaPageView(pathname);
  }, [pathname, search]);
  // visiteur qui accepte la mesure sur sa page d'arrivée (cas des visiteurs des pubs) : sa visite et sa source sont comptées
  useEffect(() => {
    const compter = () => trackPageViewApresAccord(pathname + search);
    window.addEventListener(CONSENT_EVENT, compter);
    return () => window.removeEventListener(CONSENT_EVENT, compter);
  }, [pathname, search]);
  return null;
};

export default ScrollToTop;
