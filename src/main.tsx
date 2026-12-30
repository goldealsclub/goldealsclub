import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import FiletErreur from "./components/FiletErreur";
// Polices du site, hébergées avec lui (latin seulement téléchargé grâce à unicode-range) :
// plus de chaîne bloquante index.css → fonts.googleapis.com → fonts.gstatic.com, ni d'appel à Google avant le choix cookies.
import "@fontsource-variable/syne";
import "@fontsource-variable/sora";
import "./index.css";
import { installerMasterTag } from "./lib/awin-mastertag";

// Awin MasterTag : seulement après l'accord « mesure d'audience »
installerMasterTag();

createRoot(document.getElementById("root")!).render(
  <FiletErreur>
    <App />
  </FiletErreur>,
);
