/** Envoi au formulaire de contact / signalement (/api/contact). Confirmation seulement si le serveur a accepté. */
export type ReponseContact = { ok: boolean; erreur?: string; erreurs?: Record<string, string> };

export async function envoyerContact(donnees: Record<string, unknown>): Promise<ReponseContact> {
  try {
    const r = await fetch("/api/contact", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(donnees) });
    const j = await r.json().catch(() => ({}));
    if (r.ok && j.ok) return { ok: true };
    return { ok: false, erreur: j.erreur || (j.erreurs ? "Vérifiez les champs signalés." : "Le message n'a pas pu être envoyé. Réessayez."), erreurs: j.erreurs };
  } catch {
    return { ok: false, erreur: "Connexion impossible : vérifiez votre réseau et réessayez. Votre texte est conservé." };
  }
}
