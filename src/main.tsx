import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import FiletErreur from "./components/FiletErreur";
import "./index.css";
import { installerMasterTag } from "./lib/awin-mastertag";

// Awin MasterTag : seulement après l'accord « mesure d'audience »
installerMasterTag();

createRoot(document.getElementById("root")!).render(
  <FiletErreur>
    <App />
  </FiletErreur>,
);
