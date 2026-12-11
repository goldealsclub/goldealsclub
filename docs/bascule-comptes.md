# Bascule des comptes clients : Lovable Cloud → projet Supabase « goldealsclub » (wyfqswrhlupauvwutlla)

## Déjà prêt (11/12/2026)
- Tables, règles de sécurité (RLS), fonctions `has_role` / `get_deal_vote_scores`, déclencheur de création de profil : présents.
- Fonctions serveur (admin-users, assign-admin, daily-alerts…) : déployées.
- Authentification : URL du site = https://www.goldealsclub.com ; redirections autorisées : goldealsclub.com, .fr (avec et sans www), goldealsclub.vercel.app ; confirmation e-mail obligatoire.
- Base allégée (1,1 Go → 13 Mo) : le blocage « quota dépassé » doit se lever au renouvellement du 20/12/2026.
- Code : la connexion Google bascule toute seule en mode Supabase standard quand `VITE_SUPABASE_URL` pointe vers notre projet ; Apple est masqué sauf `VITE_ENABLE_APPLE_LOGIN=true`.
- Modèles d'e-mails en français : `supabase/templates/confirmation.html` et `reinitialisation.html`.

## À faire par Goldy (mots de passe / clés : jamais saisis par Claude)
1. **Brevo** (envoi des e-mails, gratuit 300/jour) : créer le compte, vérifier l'expéditeur contact@goldealsclub.com,
   puis dans Supabase → Authentication → Emails → SMTP Settings : hôte `smtp-relay.brevo.com`, port `587`,
   identifiant et clé SMTP Brevo, expéditeur « GOLDEALS CLUB » <contact@goldealsclub.com>.
2. **Google** : Google Cloud Console → identifiants OAuth « Application Web », URI de redirection autorisée
   `https://wyfqswrhlupauvwutlla.supabase.co/auth/v1/callback` ; coller l'ID client et le secret dans
   Supabase → Sign In / Providers → Google.

## Le jour de la bascule (après le 20/12, blocage levé)
1. Vérifier que `https://wyfqswrhlupauvwutlla.supabase.co/auth/v1/health` répond 200 (et non 402).
2. Coller les modèles d'e-mails (objets indiqués en tête de fichier).
3. Vercel → goldealsclub → Environment Variables (Production) : `VITE_SUPABASE_URL` =
   `https://wyfqswrhlupauvwutlla.supabase.co`, `VITE_SUPABASE_PUBLISHABLE_KEY` = clé publique du projet
   (Supabase → Project Settings → API), `VITE_SUPABASE_PROJECT_ID` = `wyfqswrhlupauvwutlla`. Redéployer.
4. Tester : inscription, e-mail reçu, connexion, favori, mot de passe oublié, Google.
5. Goldy se réinscrit ; lui redonner le rôle admin :
   `insert into public.user_roles (user_id, role) select id, 'admin' from auth.users where email = 'goldealsclub@gmail.com';`
6. Les 3 anciens comptes Lovable devront se réinscrire (mots de passe non récupérables).

## Retour arrière
Remettre les trois variables Vercel sur le projet Lovable (`yyqgxhuzobmqygksbaze`) et redéployer.
