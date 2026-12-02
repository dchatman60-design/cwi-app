-- =====================================================================
-- CWI App — suppliers, and products from suppliers other than Pemko
-- Run once in Supabase → SQL Editor. Safe to re-run.
--
-- The catalog (pemko_products) now carries a supplier. Pemko's list stays
-- as loaded: its part numbers, units and prices can't be changed from the
-- app. Products from other suppliers — e.g. Atlas, who makes CWI's custom
-- brass sill covers and thresholds — can be added and edited by the team,
-- then put on quotes like any other product (markup applies).
-- =====================================================================

create table if not exists public.suppliers (
  id            uuid primary key default gen_random_uuid(),
  created_at    timestamptz not null default now(),
  name          text not null unique,
  contact_name  text,
  phone         text,
  email         text,
  website       text,
  notes         text
);
alter table public.suppliers enable row level security;
drop policy if exists suppliers_all on public.suppliers;
create policy suppliers_all on public.suppliers for all to authenticated
  using (public.is_active_member()) with check (public.is_active_member());

insert into public.suppliers (name, website, notes)
values ('Pemko', 'https://www.pemko.com', 'Weatherstrip, thresholds and door bottoms. July 2026 list prices.')
on conflict (name) do nothing;
insert into public.suppliers (name, notes)
values ('Atlas', 'Makes CWI''s custom brass pieces: sill covers and thresholds, made to order.')
on conflict (name) do nothing;

alter table public.pemko_products add column if not exists supplier_id uuid references public.suppliers(id);
alter table public.pemko_products add column if not exists is_custom boolean not null default false;
alter table public.pemko_products add column if not exists created_by uuid;
update public.pemko_products set supplier_id = (select id from public.suppliers where name = 'Pemko') where supplier_id is null;
create index if not exists pemko_products_supplier_idx on public.pemko_products (supplier_id);

-- Team members can add products (any supplier but Pemko) and edit them.
drop policy if exists pemko_products_team_insert on public.pemko_products;
create policy pemko_products_team_insert on public.pemko_products for insert to authenticated
  with check (public.is_active_member() and supplier_id is distinct from (select id from public.suppliers where name = 'Pemko'));

grant insert (sku, description, category, uom, list_price, price_per_lf, notes, material, available_finishes, supplier_id, is_custom, created_by)
  on public.pemko_products to authenticated;
grant update (sku, description, category, uom, list_price, price_per_lf, notes, material, available_finishes, supplier_id, is_custom,
              original_description, description_updated_at, description_updated_by)
  on public.pemko_products to authenticated;

-- Pemko's own rows: only descriptions and notes may change (as before 020).
create or replace function public.protect_pemko_list() returns trigger
language plpgsql as $$
declare pemko uuid := (select id from public.suppliers where name = 'Pemko');
begin
  if old.supplier_id = pemko and (
       new.sku is distinct from old.sku or new.uom is distinct from old.uom
       or new.list_price is distinct from old.list_price or new.price_per_lf is distinct from old.price_per_lf
       or new.supplier_id is distinct from old.supplier_id or new.category is distinct from old.category
       or new.is_custom is distinct from old.is_custom) then
    raise exception 'Pemko list items can''t be changed (only their description and notes).';
  end if;
  return new;
end $$;
drop trigger if exists protect_pemko_list on public.pemko_products;
create trigger protect_pemko_list before update on public.pemko_products
  for each row execute function public.protect_pemko_list();
