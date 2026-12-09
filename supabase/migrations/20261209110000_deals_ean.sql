-- Code-barres (EAN/GTIN) des produits : vérification des remises entre partenaires.
ALTER TABLE public.deals ADD COLUMN IF NOT EXISTS ean text;
