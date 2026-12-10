-- Taille de chaque ligne de flux (une ligne = une taille) : filtre par taille sur le site.
ALTER TABLE public.deals ADD COLUMN IF NOT EXISTS size text;
