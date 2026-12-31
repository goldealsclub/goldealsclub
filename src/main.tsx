import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import FiletErreur from "./components/FiletErreur";
// Polices du site, hébergées avec lui (latin seulement téléchargé grâce à unicode-range) :
// plus de chaîne bloquante index.css → fonts.googleapis.com → fonts.gstatic.com, ni d'appel à Google avant le choix cookies.
import "@fontsource-variable/syne";
import "@fontsource-variable/sora";
import "./index.css";
import { installerMasterTag } from "./lib/awin-mastertag";
import { campagneVisite, sourceVisite } from "./lib/track-click";

// Awin MasterTag : seulement après l'accord « mesure d'audience »
installerMasterTag();

// Source et campagne de la pub (utm_source, utm_campaign) gardées dès l'arrivée pour toute la session :
// la navigation interne fait disparaître les paramètres de l'adresse, l'attribution doit rester.
sourceVisite();
campagneVisite();

createRoot(document.getElementById("root")!).render(
  <FiletErreur>
    <App />
  </FiletErreur>,
);
