-- 025: Manual price on a quote. When set, Total Job is this amount instead of
-- the calculated total; the difference is spread across the doors on the cut
-- sheet like install labor, and shown as a "Price adjustment" internally.
alter table public.quotes add column if not exists total_override numeric(12,2);
comment on column public.quotes.total_override is
  'Manual Total Job. Null = use the calculated total (lines + markup + install days).';
