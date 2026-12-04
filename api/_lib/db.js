// Connexion à la base Postgres de Supabase (variable Vercel SUPABASE_DB_URL).
//
// L'API REST de Supabase est bloquée (quota de trafic dépassé) mais la base
// elle-même fonctionne : le site y enregistre les clics sortants et les
// favoris en passant par /api/evt, et le tableau de bord les lit ici.
import postgres from "postgres";

let sql = null;
export function base() {
  const url = process.env.SUPABASE_DB_URL;
  if (!url) return null;
  if (!sql) sql = postgres(url, { max: 1, idle_timeout: 20, connect_timeout: 10, prepare: false, ssl: "require" });
  return sql;
}

// Date de mise en service de la collecte : enregistrée au premier passage,
// pour qu'un zéro avant cette date ne soit jamais pris pour une absence de clic.
let collecteNotee = false;
export async function noterCollecte(sql) {
  if (collecteNotee) return;
  await sql`create table if not exists public.goldeals_collecte (cle text primary key, debut timestamptz not null default now())`;
  await sql`alter table public.goldeals_collecte enable row level security`;
  await sql`insert into public.goldeals_collecte (cle) values ('evenements') on conflict (cle) do nothing`;
  collecteNotee = true;
}
