import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { trackPageView } from "@/lib/track-pageview";
import { metaPageView } from "@/lib/meta-pixel";

const ScrollToTop = () => {
  const { pathname, search } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
    trackPageView(pathname + search);
    metaPageView(pathname);
  }, [pathname, search]);
  return null;
};

export default ScrollToTop;
