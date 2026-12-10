-- =====================================================================
-- CWI App — job board report: days in each stage
-- Run once in Supabase → SQL Editor. Safe to re-run.
--
-- jobs.status_changed_at records when a job last moved to a new board
-- column, so the job board report can show "days in this stage".
-- Existing jobs start from their last update. A trigger keeps it current
-- however the status is changed (board, job page or anywhere else).
-- =====================================================================

alter table public.jobs add column if not exists status_changed_at timestamptz;

update public.jobs set status_changed_at = coalesce(updated_at, created_at, now())
where status_changed_at is null;

alter table public.jobs alter column status_changed_at set default now();
alter table public.jobs alter column status_changed_at set not null;

create or replace function public.jobs_track_status_change()
returns trigger
language plpgsql
as $$
begin
  if new.status is distinct from old.status then
    new.status_changed_at := now();
  end if;
  return new;
end;
$$;

drop trigger if exists jobs_track_status_change on public.jobs;
create trigger jobs_track_status_change
  before update of status on public.jobs
  for each row execute function public.jobs_track_status_change();
