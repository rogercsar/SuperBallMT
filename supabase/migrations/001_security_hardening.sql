-- Superball MT - Hardened Supabase Database Schema (Supabase Auth + Strict RLS)
-- Execute no SQL Editor do seu projeto Supabase.

create extension if not exists "uuid-ossp";

-- 1. Perfis de Usuários / Jogadores (vinculados ao auth.users quando Supabase Auth está ativo)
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

alter table public.profiles add column if not exists auth_user_id uuid unique references auth.users(id) on delete cascade;
alter table public.profiles add column if not exists full_name text;
alter table public.profiles add column if not exists birth_date date;
alter table public.profiles add column if not exists email text unique;
alter table public.profiles add column if not exists password_hash text;

-- 2. Times de Mato Grosso (catálogo público de leitura)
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

-- 4. Histórico de Partidas (inclui colunas de pênaltis)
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

alter table public.matches add column if not exists penalty_home_score integer;
alter table public.matches add column if not exists penalty_away_score integer;
alter table public.matches add column if not exists penalty_winner text;

-- 5. View pública de ranking (sem PII nem password_hash!)
create or replace view public.public_leaderboard as
select
  id,
  username,
  favorite_team_id,
  wins,
  draws,
  losses,
  goals_scored
from public.profiles
order by wins desc, goals_scored desc
limit 20;

-- 6. RPC atômica para gravar partida e atualizar estatísticas (evita race condition)
create or replace function public.record_match_result(
  p_profile_id uuid,
  p_tournament_id uuid,
  p_home_team_id text,
  p_away_team_id text,
  p_home_score integer,
  p_away_score integer,
  p_home_possession integer,
  p_home_shots integer,
  p_away_shots integer,
  p_match_mode text,
  p_penalty_home_score integer default null,
  p_penalty_away_score integer default null,
  p_penalty_winner text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_won integer := 0;
  v_drew integer := 0;
  v_lost integer := 0;
  v_owner uuid;
begin
  -- Se o usuário estiver autenticado via Supabase Auth, valida posse do perfil
  if auth.uid() is not null and p_profile_id is not null then
    select auth_user_id into v_owner from public.profiles where id = p_profile_id;
    if v_owner is not null and v_owner <> auth.uid() then
      raise exception 'Forbidden: profile does not belong to current user';
    end if;
  end if;

  if p_home_score < 0 or p_away_score < 0 or p_home_score > 99 or p_away_score > 99 then
    raise exception 'Invalid score range';
  end if;

  insert into public.matches (
    profile_id, tournament_id, home_team_id, away_team_id,
    home_score, away_score, penalty_home_score, penalty_away_score, penalty_winner,
    home_possession, home_shots, away_shots, match_mode
  ) values (
    p_profile_id, p_tournament_id, p_home_team_id, p_away_team_id,
    p_home_score, p_away_score, p_penalty_home_score, p_penalty_away_score, p_penalty_winner,
    greatest(0, least(100, p_home_possession)), greatest(0, p_home_shots), greatest(0, p_away_shots), p_match_mode
  );

  if p_profile_id is not null then
    if p_home_score > p_away_score or (p_home_score = p_away_score and p_penalty_winner = 'home') then
      v_won := 1;
    elsif p_home_score < p_away_score or (p_home_score = p_away_score and p_penalty_winner = 'away') then
      v_lost := 1;
    else
      v_drew := 1;
    end if;

    update public.profiles
    set
      wins = coalesce(wins, 0) + v_won,
      draws = coalesce(draws, 0) + v_drew,
      losses = coalesce(losses, 0) + v_lost,
      goals_scored = coalesce(goals_scored, 0) + p_home_score
    where id = p_profile_id;
  end if;
end;
$$;

-- 7. Permissões mínimas e RLS restritiva (execute apenas após migrar clientes para Supabase Auth)
revoke all on all tables in schema public from anon;
grant usage on schema public to anon, authenticated;
grant select on public.teams to anon, authenticated;
grant select on public.public_leaderboard to anon, authenticated;
grant select, insert, update, delete on public.profiles, public.tournaments, public.matches to authenticated;
grant execute on function public.record_match_result to authenticated;

alter table public.profiles enable row level security;
alter table public.teams enable row level security;
alter table public.tournaments enable row level security;
alter table public.matches enable row level security;

drop policy if exists "Allow all profiles" on public.profiles;
drop policy if exists "Allow all teams" on public.teams;
drop policy if exists "Allow all tournaments" on public.tournaments;
drop policy if exists "Allow all matches" on public.matches;

create policy "Teams public read" on public.teams for select to anon, authenticated using (true);
create policy "Profiles owner read" on public.profiles for select to authenticated using (auth_user_id = auth.uid());
create policy "Profiles owner insert" on public.profiles for insert to authenticated with check (auth_user_id = auth.uid());
create policy "Profiles owner update" on public.profiles for update to authenticated using (auth_user_id = auth.uid()) with check (auth_user_id = auth.uid());
create policy "Tournaments owner all" on public.tournaments for all to authenticated
  using (profile_id in (select id from public.profiles where auth_user_id = auth.uid()))
  with check (profile_id in (select id from public.profiles where auth_user_id = auth.uid()));
create policy "Matches owner read" on public.matches for select to authenticated
  using (profile_id in (select id from public.profiles where auth_user_id = auth.uid()));
create policy "Matches owner insert" on public.matches for insert to authenticated
  with check (profile_id in (select id from public.profiles where auth_user_id = auth.uid()));
