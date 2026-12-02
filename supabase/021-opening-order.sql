-- =====================================================================
-- CWI App — opening order
-- Run once in Supabase → SQL Editor. Safe to re-run.
--
-- Openings list by type (single doors, French/double doors, bi-folds,
-- other, windows) and, within a type, in the order the team sets with
-- the up/down arrows on the Openings tab. New openings (no sort_order yet)
-- go to the end of their type, oldest first.
-- =====================================================================

alter table public.openings add column if not exists sort_order int;

update public.openings o set sort_order = r.n
from (select id, row_number() over (partition by job_id order by created_at) as n from public.openings) r
where r.id = o.id and o.sort_order is null;
