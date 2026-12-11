import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import { messageErreurAuth } from "@/lib/auth-erreurs";
import Header from "@/components/Header";
import Footer from "@/components/Footer";

const ResetPasswordPage = () => {
  const navigate = useNavigate();
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [ready, setReady] = useState(false);

  const [verifie, setVerifie] = useState(false);

  useEffect(() => {
    // Le client Supabase peut consommer le jeton du lien (et nettoyer l'URL) avant ce rendu :
    // on accepte donc le jeton dans l'URL, l'événement PASSWORD_RECOVERY ou une session déjà ouverte.
    const url = window.location.hash + window.location.search;
    if (/type=recovery|[?&]code=/.test(url)) setReady(true);
    const { data: abo } = supabase.auth.onAuthStateChange((evenement, session) => {
      if (evenement === "PASSWORD_RECOVERY" || (session && evenement === "SIGNED_IN")) setReady(true);
    });
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) setReady(true);
      setVerifie(true);
    });
    const minuterie = setTimeout(() => setVerifie(true), 4000);
    return () => { abo.subscription.unsubscribe(); clearTimeout(minuterie); };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    const { error } = await supabase.auth.updateUser({ password });
    if (error) {
      toast.error(messageErreurAuth(error));
    } else {
      toast.success("Mot de passe mis à jour !");
      navigate("/");
    }
    setLoading(false);
  };

  if (!ready) {
    return (
      <div className="min-h-screen bg-background flex flex-col">
        <Header />
        <main className="flex-1 flex items-center justify-center">
          <div className="text-center px-4">
            <p className="font-body text-foreground/50">{verifie ? "Lien invalide ou expiré." : "Vérification du lien…"}</p>
            {verifie && (
              <a href="/auth" className="inline-block mt-4 text-xs font-body underline text-foreground/60 hover:text-foreground">
                Redemander un e-mail via « Mot de passe oublié »
              </a>
            )}
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <Header />
      <main className="flex-1 flex items-center justify-center py-16 px-4">
        <div className="w-full max-w-sm">
          <h1 className="font-display text-2xl uppercase tracking-wider mb-6">
            Nouveau mot de passe
          </h1>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="text-[10px] font-display uppercase tracking-wider text-foreground/60 mb-1.5 block">
                Nouveau mot de passe
              </label>
              <Input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                required
                minLength={6}
                className="border-foreground/15 bg-transparent font-body text-sm"
              />
            </div>
            <Button type="submit" variant="hero" className="w-full" disabled={loading}>
              {loading ? "..." : "Mettre à jour"}
            </Button>
          </form>
        </div>
      </main>
      <Footer />
    </div>
  );
};

export default ResetPasswordPage;
