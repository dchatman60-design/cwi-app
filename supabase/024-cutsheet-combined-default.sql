-- =====================================================================
-- CWI App — cut sheet combines materials and labor by default
-- Run once in Supabase → SQL Editor. Safe to re-run.
--
-- New quotes start with one combined price per door on the cut sheet.
-- Existing quotes were switched to combined as well (Dec 17, 2026); the
-- "Combine materials and labor" toggle on the cut sheet still turns it off.
-- =====================================================================

alter table public.quotes alter column cutsheet_combined set default true;
update public.quotes set cutsheet_combined = true where cutsheet_combined = false;
