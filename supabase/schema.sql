-- Superball MT - Supabase Database Schema
-- NOTA DE SEGURANÇA: Para produção, aplique também supabase/migrations/001_security_hardening.sql
-- e ative Supabase Auth para restringir todas as tabelas por auth.uid().

create extension if not exists "uuid-ossp";

create table if not exists public.profiles (
  id uuid primary key default uuid_generate_v4(),
  auth_user_id uuid unique references auth.users(id) on delete cascade,
  username text unique not null,
  full_name text,
  birth_date date,
  email text unique,
  password_hash text,
  favorite_team_id text default 'coxipo',
  wins integer not null default 0,
  draws integer not null default 0,
  losses integer not null default 0,
  goals_scored integer not null default 0,
  created_at timestamptz default now()
);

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

create table if not exists public.matches (
  id uuid primary key default uuid_generate_v4(),
  profile_id uuid references public.profiles(id) on delete set null,
  tournament_id uuid references public.tournaments(id) on delete set null,
  home_team_id text not null,
  away_team_id text not null,
  home_score integer not null default 0,
  away_score integer not null default 0,
  penalty_home_score integer,
  penalty_away_score integer,
  penalty_winner text check (penalty_winner in ('home', 'away')),
  home_possession integer default 50,
  home_shots integer default 0,
  away_shots integer default 0,
  match_mode text not null default '1P_CPU',
  played_at timestamptz default now()
);

alter table public.profiles enable row level security;
alter table public.teams enable row level security;
alter table public.tournaments enable row level security;
alter table public.matches enable row level security;
