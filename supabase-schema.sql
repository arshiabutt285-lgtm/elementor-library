-- Elementor Section Library (company version) — Supabase schema
-- Run this whole file once in Supabase Dashboard > SQL Editor.
-- Safe to re-run.

create extension if not exists pgcrypto;

-- Profiles: one row per registered user, with role.
-- New users start as 'customer' (pending). Admin approves by setting role to 'editor' or 'admin'.
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  role text not null default 'customer' check (role in ('admin','editor','customer')),
  created_at timestamptz not null default now()
);

-- Shared library: sections + templates for the whole team.
create table if not exists public.sections (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  category text not null default 'Imported',
  tags text[] not null default '{}',
  style text not null default 'light' check (style in ('light','dark')),
  notes text not null default '',
  layout text not null default 'features',
  data jsonb not null default '{}'::jsonb,       -- heading, subheading, buttonText, items, flags, colors
  elementor_json text,                            -- exact imported template JSON (templates) or null = build from data
  preview_image text,                             -- optional image URL / data URL
  favorite boolean not null default false,
  use_count int not null default 0,
  owner_id uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists sections_category_idx on public.sections(category);
create index if not exists sections_created_idx on public.sections(created_at desc);

-- Auto-create profile on signup (role customer = pending approval).
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, role)
  values (new.id, new.email, 'customer')
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Role helpers
create or replace function public.my_role()
returns text language sql stable security definer set search_path = public as $$
  select coalesce((select role from public.profiles where id = auth.uid()), 'customer')
$$;

create or replace function public.is_team()
returns boolean language sql stable security definer set search_path = public as $$
  select public.my_role() in ('admin','editor')
$$;

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select public.my_role() = 'admin'
$$;

-- Row Level Security
alter table public.profiles enable row level security;
alter table public.sections enable row level security;

drop policy if exists "profiles read own or admin" on public.profiles;
create policy "profiles read own or admin" on public.profiles
  for select using (id = auth.uid() or public.is_admin());

drop policy if exists "profiles admin update" on public.profiles;
create policy "profiles admin update" on public.profiles
  for update using (public.is_admin()) with check (public.is_admin());

-- Sections: approved team (admin/editor) can read the shared library.
-- Editors can add, and edit/delete their own. Admin can edit/delete everything.
drop policy if exists "sections team read" on public.sections;
create policy "sections team read" on public.sections
  for select using (public.is_team());

drop policy if exists "sections team insert" on public.sections;
create policy "sections team insert" on public.sections
  for insert with check (public.is_team() and owner_id = auth.uid());

drop policy if exists "sections owner or admin update" on public.sections;
create policy "sections owner or admin update" on public.sections
  for update using (public.is_admin() or (public.is_team() and owner_id = auth.uid()))
  with check (public.is_admin() or (public.is_team() and owner_id = auth.uid()));

drop policy if exists "sections owner or admin delete" on public.sections;
create policy "sections owner or admin delete" on public.sections
  for delete using (public.is_admin() or (public.is_team() and owner_id = auth.uid()));

-- Seed note: the 15 starter sections ship inside index.html and show for everyone.
-- When an admin clicks "Save starters to shared library" in the tool (or saves any
-- section), rows land in this table and the whole team sees them.
-- To make yourself admin after registering (replace the email):
--   update public.profiles set role = 'admin' where email = 'you@company.com';
-- To approve a teammate as editor:
--   update public.profiles set role = 'editor' where email = 'teammate@company.com';

-- Table privileges (RLS policies above still control which rows are visible)
grant select, insert, update, delete on public.sections to authenticated;
grant select, update on public.profiles to authenticated;
grant execute on function public.my_role() to authenticated, anon;
grant execute on function public.is_team() to authenticated, anon;
grant execute on function public.is_admin() to authenticated, anon;
