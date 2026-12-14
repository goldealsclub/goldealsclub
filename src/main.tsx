import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import FiletErreur from "./components/FiletErreur";
import "./index.css";

createRoot(document.getElementById("root")!).render(
  <FiletErreur>
    <App />
  </FiletErreur>,
);
