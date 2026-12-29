-- Superball MT - Supabase Database Schema (Idempotente)
-- Execute este script no SQL Editor do seu projeto Supabase

create extension if not exists "uuid-ossp";

-- 1. Perfis de Usuários / Jogadores
create table if not exists public.profiles (
  id uuid primary key default uuid_generate_v4(),
  username text unique not null,
  full_name text,
  birth_date date,
  email text unique,
  password_hash text,
  favorite_team_id text default 'coxipo',
  wins integer default 0,
  draws integer default 0,
  losses integer default 0,
  goals_scored integer default 0,
  created_at timestamptz default now()
);

-- Garante que colunas novas existam caso a tabela já tenha sido criada antes
alter table public.profiles add column if not exists full_name text;
alter table public.profiles add column if not exists birth_date date;
alter table public.profiles add column if not exists email text unique;
alter table public.profiles add column if not exists password_hash text;

-- 2. Times de Mato Grosso
create table if not exists public.teams (
  id text primary key,
  name text not null,
  short_name text not null,
  city text not null,
  stadium text not null,
  default_formation text not null,
  attack_stars numeric(2,1) default 4.0,
  midfield_stars numeric(2,1) default 4.0,
  defense_stars numeric(2,1) default 4.0,
  primary_color text not null,
  secondary_color text not null,
  created_at timestamptz default now()
);

-- 3. Campeonatos (Copa Mato Grosso)
create table if not exists public.tournaments (
  id uuid primary key default uuid_generate_v4(),
  profile_id uuid references public.profiles(id) on delete set null,
  name text not null default 'Copa Mato Grosso de Várzea',
  chosen_team_id text not null,
  current_stage text not null default 'quartas',
  status text not null default 'active',
  bracket_json jsonb,
  created_at timestamptz default now()
);

alter table public.tournaments add column if not exists bracket_json jsonb;

-- 4. Histórico de Partidas
create table if not exists public.matches (
  id uuid primary key default uuid_generate_v4(),
  profile_id uuid references public.profiles(id) on delete set null,
  tournament_id uuid references public.tournaments(id) on delete set null,
  home_team_id text not null,
  away_team_id text not null,
  home_score integer not null default 0,
  away_score integer not null default 0,
  home_possession integer default 50,
  home_shots integer default 0,
  away_shots integer default 0,
  match_mode text not null default '1P_CPU',
  played_at timestamptz default now()
);

-- Permissões para as roles anon e authenticated (obrigatório para chave publishable/anon)
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on all tables in schema public to anon, authenticated;
grant usage, select on all sequences in schema public to anon, authenticated;

-- Políticas abertas para leitura/escrita com chave publishable
alter table public.profiles enable row level security;
alter table public.teams enable row level security;
alter table public.tournaments enable row level security;
alter table public.matches enable row level security;

drop policy if exists "Allow all profiles" on public.profiles;
drop policy if exists "Allow all teams" on public.teams;
drop policy if exists "Allow all tournaments" on public.tournaments;
drop policy if exists "Allow all matches" on public.matches;

create policy "Allow all profiles" on public.profiles for all to anon, authenticated using (true) with check (true);
create policy "Allow all teams" on public.teams for all to anon, authenticated using (true) with check (true);
create policy "Allow all tournaments" on public.tournaments for all to anon, authenticated using (true) with check (true);
create policy "Allow all matches" on public.matches for all to anon, authenticated using (true) with check (true);
