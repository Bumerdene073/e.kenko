-- Run once in Supabase > Kenko Store > SQL Editor. Safe to run again.
-- Adds an optional composition field; keeps all existing product data intact.
alter table public.products
  add column if not exists ingredients text;
