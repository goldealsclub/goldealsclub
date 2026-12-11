// Traduit les erreurs Supabase Auth (en anglais) en messages clairs pour les visiteurs.
const MESSAGES: Array<[RegExp, string]> = [
  [/invalid login credentials/i, "E-mail ou mot de passe incorrect."],
  [/email not confirmed/i, "Votre adresse n'est pas encore confirmée : cliquez sur le lien reçu par e-mail (pensez aux spams)."],
  [/user already registered|already been registered/i, "Un compte existe déjà avec cette adresse. Connectez-vous ou utilisez « Mot de passe oublié »."],
  [/password should be at least|password.*(short|length)/i, "Le mot de passe doit contenir au moins 6 caractères."],
  [/weak.?password|pwned|known to be weak/i, "Ce mot de passe est trop facile à deviner : choisissez-en un plus solide."],
  [/(unable to validate|invalid).*email|email.*invalid/i, "Adresse e-mail invalide."],
  [/rate limit|too many requests|security purposes/i, "Trop de tentatives. Patientez une minute avant de réessayer."],
  [/signups? not allowed|signup.*disabled/i, "Les inscriptions sont momentanément fermées."],
  [/same.*password|different from the old/i, "Le nouveau mot de passe doit être différent de l'ancien."],
  [/session.*(missing|expired)|jwt expired|auth session missing/i, "Votre lien a expiré. Recommencez la procédure."],
  [/failed to fetch|network/i, "Connexion impossible. Vérifiez votre réseau et réessayez."],
];

export function messageErreurAuth(err: unknown): string {
  const brut = (err as { message?: string } | null)?.message ?? String(err ?? "");
  for (const [motif, message] of MESSAGES) if (motif.test(brut)) return message;
  return "Une erreur est survenue. Réessayez dans un instant.";
}
