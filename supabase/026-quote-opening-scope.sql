-- 026: Work steps per door for a single quote (used by option quotes).
-- { "<opening_id>": ["step", "step", ...] } — when set, the proposal and cut
-- sheet print these steps for that door on this quote instead of the line
-- descriptions. The door's own scope (openings.scope_items) is untouched.
alter table public.quotes add column if not exists opening_scope jsonb not null default '{}'::jsonb;
