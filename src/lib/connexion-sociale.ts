// Connexion Google / Apple — deux modes, choisis automatiquement :
// 1. Comptes sur Lovable Cloud (projet yyqgxhuzobmqygksbaze) : les identifiants Google/Apple
//    n'existent que dans le service de connexion de Lovable (« broker ») ; un appel direct à
//    Supabase renvoie « missing OAuth secret ». On passe par ce broker puis on ouvre la session.
// 2. Comptes sur notre propre projet Supabase : connexion standard Supabase (fournisseur Google
//    configuré dans Authentication → Sign In / Providers).
import { supabase } from "@/integrations/supabase/client";

const PROJET_LOVABLE = "yyqgxhuzobmqygksbaze";
export const MODE_LOVABLE = String(import.meta.env.VITE_SUPABASE_URL ?? "").includes(PROJET_LOVABLE);
/** Apple : disponible via Lovable ; sur notre projet, seulement si un compte développeur Apple est configuré. */
export const APPLE_DISPONIBLE = MODE_LOVABLE || import.meta.env.VITE_ENABLE_APPLE_LOGIN === "true";

const BROKER = "https://goldealsclub.lovable.app/~oauth/initiate";
const CLE_ETAT = "gdc:oauth-etat";
const CLE_SUITE = "gdc:oauth-suite";

export type Fournisseur = "google" | "apple";

function etatAleatoire(): string {
  const octets = new Uint8Array(16);
  crypto.getRandomValues(octets);
  return [...octets].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export function connexionSociale(fournisseur: Fournisseur, suite = "/") {
  const suiteSure = suite.startsWith("/") && !suite.startsWith("//") ? suite : "/";
  if (!MODE_LOVABLE) {
    try { sessionStorage.setItem("auth:next", suiteSure); } catch { /* ignoré */ }
    void supabase.auth.signInWithOAuth({
      provider: fournisseur,
      options: { redirectTo: `${window.location.origin}/auth` },
    });
    return;
  }
  const etat = etatAleatoire();
  try {
    sessionStorage.setItem(CLE_ETAT, etat);
    sessionStorage.setItem(CLE_SUITE, suiteSure);
  } catch { /* navigation privée stricte : l'état sera vérifié sans stockage */ }
  const params = new URLSearchParams({
    provider: fournisseur,
    redirect_uri: `${window.location.origin}/auth`,
    state: etat,
  });
  window.location.href = `${BROKER}?${params.toString()}`;
}

export type ResultatRetour = { statut: "connecte"; suite: string } | { statut: "erreur"; message: string } | null;

/** À appeler au chargement : traite le retour du broker (jetons ou erreur dans l'URL). */
export async function traiterRetourConnexionSociale(): Promise<ResultatRetour> {
  const brut = new URLSearchParams(window.location.search);
  const hash = new URLSearchParams(window.location.hash.replace(/^#/, ""));
  const lire = (k: string) => brut.get(k) ?? hash.get(k);

  const etatRecu = lire("state");
  let etatAttendu: string | null = null;
  let suite = "/";
  try {
    etatAttendu = sessionStorage.getItem(CLE_ETAT);
    suite = sessionStorage.getItem(CLE_SUITE) ?? "/";
  } catch { /* ignoré */ }
  if (!etatAttendu || !etatRecu) return null; // pas un retour de connexion sociale
  if (etatRecu !== etatAttendu) return { statut: "erreur", message: "La connexion a expiré. Réessayez." };

  const nettoyer = () => {
    try { sessionStorage.removeItem(CLE_ETAT); sessionStorage.removeItem(CLE_SUITE); } catch { /* ignoré */ }
    window.history.replaceState(null, "", window.location.pathname);
  };

  const erreur = lire("error_description") ?? lire("error");
  if (erreur) {
    nettoyer();
    return { statut: "erreur", message: /cancel|denied/i.test(erreur) ? "Connexion annulée." : "La connexion a échoué. Réessayez ou utilisez votre e-mail." };
  }

  const access_token = lire("access_token");
  const refresh_token = lire("refresh_token");
  if (!access_token || !refresh_token) {
    // Le client Supabase a peut-être déjà ouvert la session à partir de l'URL.
    const { data } = await supabase.auth.getSession();
    nettoyer();
    return data.session ? { statut: "connecte", suite } : { statut: "erreur", message: "La connexion a échoué. Réessayez ou utilisez votre e-mail." };
  }
  const { error } = await supabase.auth.setSession({ access_token, refresh_token });
  nettoyer();
  return error ? { statut: "erreur", message: "La connexion a échoué. Réessayez ou utilisez votre e-mail." } : { statut: "connecte", suite };
}
