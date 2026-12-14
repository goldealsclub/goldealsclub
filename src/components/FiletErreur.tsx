import React from "react";

/**
 * Filet de sécurité : si une erreur d'affichage survient, le visiteur voit un message et
 * un bouton pour recharger, au lieu d'une page blanche.
 */
export default class FiletErreur extends React.Component<{ children: React.ReactNode }, { erreur: boolean }> {
  state = { erreur: false };

  static getDerivedStateFromError() {
    return { erreur: true };
  }

  componentDidCatch(error: unknown) {
    console.error("Erreur d'affichage", error);
  }

  render() {
    if (!this.state.erreur) return this.props.children;
    return (
      <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", padding: 24, background: "#f7f4ef", color: "#111", fontFamily: "system-ui, sans-serif", textAlign: "center" }}>
        <div>
          <p style={{ letterSpacing: "0.2em", fontSize: 12, marginBottom: 16 }}>GOLDEALS CLUB</p>
          <h1 style={{ fontSize: 22, marginBottom: 12 }}>Oups, un souci d'affichage</h1>
          <p style={{ fontSize: 14, opacity: 0.7, marginBottom: 24 }}>Recharge la page : les bons plans reviennent tout de suite.</p>
          <button
            onClick={() => window.location.reload()}
            style={{ background: "#111", color: "#fff", border: 0, padding: "12px 24px", fontSize: 12, letterSpacing: "0.15em", textTransform: "uppercase", cursor: "pointer" }}
          >
            Recharger la page
          </button>
          <p style={{ marginTop: 16 }}><a href="/" style={{ fontSize: 12, color: "#111" }}>Retour à l'accueil</a></p>
        </div>
      </div>
    );
  }
}
