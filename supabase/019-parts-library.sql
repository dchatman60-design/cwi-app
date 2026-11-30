-- =====================================================================
-- CWI App — parts library: photos and spec diagrams of the parts we install
-- Run once in Supabase → SQL Editor. Safe to re-run.
--
-- A part is anything that goes on a door: a Pemko catalog product, a custom
-- piece (Atlas brass sill cover), or something we haven't identified yet.
-- Parts without a confirmed part number are flagged needs_part_number so the
-- team can fill them in later. Photos and diagrams live in a private bucket.
-- =====================================================================

insert into storage.buckets (id, name, public)
values ('part-photos', 'part-photos', false)
on conflict (id) do nothing;

create table if not exists public.parts (
  id                 uuid primary key default gen_random_uuid(),
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  name               text not null,                 -- plain name, safe for customers ("Brass water return threshold")
  sku                text,                          -- part number, internal only; null until known
  product_id         uuid references public.pemko_products(id) on delete set null,
  needs_part_number  boolean not null default false,
  category           text,                          -- Threshold, Sweep, Weatherstrip, Seal, Sill cover…
  material           text,
  finish             text,
  description        text,                          -- what it does / where it goes, plain words
  notes              text,                          -- internal notes (label text, supplier, questions)
  aliases            text[] not null default '{}',  -- quote-line words that mean this part ("Sill Cover - Atlas")
  created_by         uuid references public.app_users(id) on delete set null
);
create index if not exists parts_sku_idx on public.parts (upper(sku));
create index if not exists parts_product_idx on public.parts (product_id);

create table if not exists public.part_photos (
  id            uuid primary key default gen_random_uuid(),
  created_at    timestamptz not null default now(),
  part_id       uuid not null references public.parts(id) on delete cascade,
  kind          text not null default 'photo',      -- photo | diagram
  storage_path  text not null,
  file_name     text,
  content_type  text,
  caption       text,
  sort_order    int not null default 0,
  uploaded_by   uuid references public.app_users(id) on delete set null,
  constraint part_photos_kind_check check (kind in ('photo', 'diagram'))
);
create index if not exists part_photos_part_idx on public.part_photos (part_id, sort_order, created_at);

alter table public.parts enable row level security;
alter table public.part_photos enable row level security;
drop policy if exists parts_all on public.parts;
create policy parts_all on public.parts for all to authenticated
  using (public.is_active_member()) with check (public.is_active_member());
drop policy if exists part_photos_all on public.part_photos;
create policy part_photos_all on public.part_photos for all to authenticated
  using (public.is_active_member()) with check (public.is_active_member());

drop policy if exists cwi_part_photos_read on storage.objects;
drop policy if exists cwi_part_photos_upload on storage.objects;
drop policy if exists cwi_part_photos_delete on storage.objects;
create policy cwi_part_photos_read on storage.objects for select to authenticated
  using (bucket_id = 'part-photos' and public.is_active_member());
create policy cwi_part_photos_upload on storage.objects for insert to authenticated
  with check (bucket_id = 'part-photos' and public.is_active_member());
create policy cwi_part_photos_delete on storage.objects for delete to authenticated
  using (bucket_id = 'part-photos' and public.is_active_member());
