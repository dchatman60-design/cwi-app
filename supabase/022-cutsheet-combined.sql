-- =====================================================================
-- CWI App — cut sheet: one price per opening
-- Run once in Supabase → SQL Editor. Safe to re-run.
--
-- When on, the cut sheet shows a single price for each opening (materials
-- and labor combined) instead of separate Materials and Labor lines.
-- =====================================================================

alter table public.quotes add column if not exists cutsheet_combined boolean not null default false;
