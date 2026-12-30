import { CLASSIC_MT_TEAMS, MT_TEAMS } from '../data/teams';
import { supabase } from '../lib/supabase';

export interface UserProfile {
  id: string;
  username: string;
  favorite_team_id: string;
  wins: number;
  draws: number;
  losses: number;
  goals_scored: number;
}

export interface TournamentMatchSlot {
  homeId: string;
  awayId: string;
  homeScore?: number;
  awayScore?: number;
  penaltyHomeScore?: number;
  penaltyAwayScore?: number;
  winnerId?: string;
}

export interface TournamentBracket {
  quartas: TournamentMatchSlot[];
  semi: TournamentMatchSlot[];
  final: TournamentMatchSlot[];
  championId?: string;
}

export interface TournamentRecord {
  id: string;
  name: string;
  chosen_team_id: string;
  current_stage: 'quartas' | 'semi' | 'final' | 'champion' | 'eliminated';
  status: string;
  bracket_json?: TournamentBracket | null;
  created_at: string;
}

export interface MatchHistoryRecord {
  id: string;
  home_team_id: string;
  away_team_id: string;
  home_score: number;
  away_score: number;
  penalty_home_score?: number | null;
  penalty_away_score?: number | null;
  penalty_winner?: 'home' | 'away' | null;
  home_possession: number;
  home_shots: number;
  away_shots: number;
  match_mode: string;
  played_at: string;
}

let teamsSynced = false;

const PROFILE_PUBLIC_COLUMNS =
  'id, username, favorite_team_id, wins, draws, losses, goals_scored';

function getLocalTournamentKey(profileId?: string | null): string {
  const scope = profileId && profileId.trim() ? profileId.trim() : 'anon';
  return `superball_active_tournament:${scope}`;
}

function readLocalTournament(profileId?: string | null): TournamentRecord | null {
  try {
    const raw = localStorage.getItem(getLocalTournamentKey(profileId));
    if (!raw) return null;
    return JSON.parse(raw) as TournamentRecord;
  } catch {
    return null;
  }
}

function writeLocalTournament(
  profileId: string | null | undefined,
  record: TournamentRecord | null
): void {
  try {
    const key = getLocalTournamentKey(profileId);
    if (record) {
      localStorage.setItem(key, JSON.stringify(record));
    } else {
      localStorage.removeItem(key);
    }
  } catch {
    // ignore storage errors
  }
}

/**
 * Generates a unique local guest identifier to prevent P2P lobby presence collisions.
 */
export function createGuestProfileId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `local-guest-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `local-guest-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

async function hashPassword(password: string): Promise<string> {
  if (typeof crypto === 'undefined' || !crypto.subtle) {
    throw new Error('Criptografia segura indisponível neste navegador (use HTTPS ou localhost).');
  }
  const enc = new TextEncoder().encode(password);
  const buf = await crypto.subtle.digest('SHA-256', enc);
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function findProfileByIdentifier(
  identifier: string,
  columns: string
): Promise<{ row: Record<string, unknown> | null; error?: string }> {
  const clean = identifier.trim();
  if (!clean) return { row: null };

  // Separate parameterized .eq() calls eliminate PostgREST .or() filter injection
  if (clean.includes('@')) {
    const { data, error } = await supabase
      .from('profiles')
      .select(columns)
      .eq('email', clean.toLowerCase())
      .maybeSingle();
    if (error) return { row: null, error: error.message };
    if (data) return { row: data as unknown as Record<string, unknown> };
  }

  const { data: byUser, error: userErr } = await supabase
    .from('profiles')
    .select(columns)
    .eq('username', clean)
    .maybeSingle();
  if (userErr) return { row: null, error: userErr.message };
  if (byUser) return { row: byUser as unknown as Record<string, unknown> };

  if (!clean.includes('@')) {
    const { data: byEmail, error: emailErr } = await supabase
      .from('profiles')
      .select(columns)
      .eq('email', clean.toLowerCase())
      .maybeSingle();
    if (emailErr) return { row: null, error: emailErr.message };
    if (byEmail) return { row: byEmail as unknown as Record<string, unknown> };
  }

  return { row: null };
}

function toPublicProfile(row: Record<string, unknown>): UserProfile {
  return {
    id: String(row.id ?? ''),
    username: String(row.username ?? 'Jogador'),
    favorite_team_id: String(row.favorite_team_id ?? 'coxipo'),
    wins: Number(row.wins ?? 0),
    draws: Number(row.draws ?? 0),
    losses: Number(row.losses ?? 0),
    goals_scored: Number(row.goals_scored ?? 0),
  };
}

export async function registerUser(params: {
  username: string;
  fullName: string;
  birthDate: string;
  email: string;
  password: string;
  favoriteTeamId: string;
}): Promise<{ profile?: UserProfile; error?: string }> {
  const username = params.username.trim();
  const fullName = params.fullName.trim();
  const birthDate = params.birthDate.trim();
  const email = params.email.trim().toLowerCase();
  if (!username || !fullName || !birthDate || !email || !params.password) {
    return { error: 'Preencha nome completo, data de nascimento, apelido, e-mail e senha.' };
  }
  if (params.password.length < 6) {
    return { error: 'A senha deve ter pelo menos 6 caracteres.' };
  }

  // Try Supabase Auth signUp first (works when strict RLS/Auth migration is active)
  try {
    const { data: authData, error: authErr } = await supabase.auth.signUp({
      email,
      password: params.password,
      options: {
        data: {
          username,
          full_name: fullName,
          birth_date: birthDate,
          favorite_team_id: params.favoriteTeamId,
        },
      },
    });
    if (!authErr && authData.user) {
      if (authData.session) {
        const { data: created } = await supabase
          .from('profiles')
          .insert({
            auth_user_id: authData.user.id,
            username,
            full_name: fullName,
            birth_date: birthDate,
            email,
            favorite_team_id: params.favoriteTeamId,
          })
          .select(PROFILE_PUBLIC_COLUMNS)
          .single();
        if (created) {
          return { profile: toPublicProfile(created as unknown as Record<string, unknown>) };
        }
        return {
          profile: {
            id: authData.user.id,
            username,
            favorite_team_id: params.favoriteTeamId,
            wins: 0,
            draws: 0,
            losses: 0,
            goals_scored: 0,
          },
        };
      }
      return {
        error:
          'Conta criada no Supabase Auth! Confirme seu e-mail antes de entrar (ou desative confirmação no painel Supabase).',
      };
    }
    if (authErr && authErr.message.toLowerCase().includes('already registered')) {
      return { error: 'Este e-mail já está cadastrado. Tente entrar ou recuperar a senha.' };
    }
  } catch {
    // Fall through to legacy table insert
  }

  let passwordHash: string;
  try {
    passwordHash = await hashPassword(params.password);
  } catch (err) {
    return { error: err instanceof Error ? err.message : 'Erro ao proteger senha.' };
  }

  try {
    const [{ data: existingUser }, { data: existingEmail }] = await Promise.all([
      supabase.from('profiles').select('id').eq('username', username).maybeSingle(),
      supabase.from('profiles').select('id').eq('email', email).maybeSingle(),
    ]);

    if (existingUser || existingEmail) {
      return { error: 'Apelido ou e-mail já cadastrado.' };
    }

    const { data: created, error } = await supabase
      .from('profiles')
      .insert({
        username,
        full_name: fullName,
        birth_date: birthDate,
        email,
        password_hash: passwordHash,
        favorite_team_id: params.favoriteTeamId,
      })
      .select(PROFILE_PUBLIC_COLUMNS)
      .single();

    if (!error && created) {
      return { profile: toPublicProfile(created as unknown as Record<string, unknown>) };
    }
    return { error: error?.message || 'Erro ao cadastrar no banco.' };
  } catch {
    return { error: 'Sem conexão com o servidor Supabase. Use "Entrar como Convidado" para jogar offline.' };
  }
}

export async function restoreSessionProfile(): Promise<UserProfile | null> {
  if (!supabase) return null;
  try {
    const { data: sessionData } = await supabase.auth.getSession();
    const user = sessionData?.session?.user;
    if (!user) return null;
    const { data: ownProfile } = await supabase
      .from('profiles')
      .select(PROFILE_PUBLIC_COLUMNS)
      .eq('auth_user_id', user.id)
      .maybeSingle();
    if (ownProfile) {
      return toPublicProfile(ownProfile as unknown as Record<string, unknown>);
    }
    return {
      id: user.id,
      username: String(user.user_metadata?.username || user.email?.split('@')[0] || 'Jogador'),
      favorite_team_id: String(user.user_metadata?.favorite_team_id || 'coxipo'),
      wins: 0,
      draws: 0,
      losses: 0,
      goals_scored: 0,
    };
  } catch {
    return null;
  }
}

export async function loginUser(params: {
  identifier: string;
  password: string;
}): Promise<{ profile?: UserProfile; error?: string }> {
  const idClean = params.identifier.trim();
  if (!idClean || !params.password) {
    return { error: 'Informe seu apelido/e-mail e senha.' };
  }

  // Support Supabase Auth if the project migrated to strict RLS (001_security_hardening.sql)
  let authErrorMsg: string | null = null;
  if (idClean.includes('@')) {
    try {
      const { data: authData, error: authErr } = await supabase.auth.signInWithPassword({
        email: idClean.toLowerCase(),
        password: params.password,
      });
      if (!authErr && authData.user) {
        const { data: ownProfile } = await supabase
          .from('profiles')
          .select(PROFILE_PUBLIC_COLUMNS)
          .eq('auth_user_id', authData.user.id)
          .maybeSingle();
        if (ownProfile) {
          return { profile: toPublicProfile(ownProfile as unknown as Record<string, unknown>) };
        }
        return {
          profile: {
            id: authData.user.id,
            username:
              String(authData.user.user_metadata?.username || '') ||
              idClean.split('@')[0],
            favorite_team_id: String(authData.user.user_metadata?.favorite_team_id || 'coxipo'),
            wins: 0,
            draws: 0,
            losses: 0,
            goals_scored: 0,
          },
        };
      }
      if (authErr) {
        authErrorMsg = authErr.message;
        if (authErr.message.toLowerCase().includes('email not confirmed')) {
          return { error: 'Confirme seu e-mail antes de entrar (ou desative confirmação no Supabase Auth).' };
        }
      }
    } catch {
      // Fall through to legacy table login check
    }
  }

  let passwordHash: string;
  try {
    passwordHash = await hashPassword(params.password);
  } catch (err) {
    return { error: err instanceof Error ? err.message : 'Erro ao validar senha.' };
  }

  try {
    const { row: found, error } = await findProfileByIdentifier(
      idClean,
      `${PROFILE_PUBLIC_COLUMNS}, password_hash`
    );

    if (error) {
      const lowerErr = error.toLowerCase();
      if (lowerErr.includes('permission denied') || lowerErr.includes('401') || lowerErr.includes('jwt')) {
        if (authErrorMsg?.toLowerCase().includes('invalid login credentials')) {
          return {
            error:
              'E-mail ou senha não encontrados no Supabase Auth. Crie sua conta na aba "Cadastrar" ou adicione o usuário em Authentication → Users no Supabase.',
          };
        }
        return {
          error:
            'Acesso negado ao Supabase (401). Crie sua conta na aba "Cadastrar" (Supabase Auth) ou entre como Convidado.',
        };
      }
      return { error: `Erro ao consultar o banco Supabase: ${error}` };
    }
    if (!found) {
      return { error: 'Usuário não encontrado. Faça seu cadastro!' };
    }

    const storedHash = typeof found.password_hash === 'string' ? found.password_hash : '';
    // Reject empty/null password_hash to prevent password bypass
    if (!storedHash || storedHash !== passwordHash) {
      return { error: 'Senha incorreta.' };
    }

    // Never return password_hash or PII in UserProfile
    return { profile: toPublicProfile(found) };
  } catch {
    return { error: 'Sem conexão com o servidor Supabase.' };
  }
}

/**
 * Triggers Supabase Auth email password reset instead of unsafe unauthenticated table overwrite.
 */
export async function resetUserPassword(params: {
  identifier: string;
}): Promise<{ ok?: boolean; error?: string }> {
  const email = params.identifier.trim().toLowerCase();
  if (!email || !email.includes('@')) {
    return { error: 'Informe um e-mail válido cadastrado para receber o link de redefinição.' };
  }
  try {
    const { error } = await supabase.auth.resetPasswordForEmail(email);
    if (error) {
      return {
        error:
          'Redefinição automática indisponível no modo atual. Solicite ao administrador do servidor a ativação do Supabase Auth por e-mail.',
      };
    }
    return { ok: true };
  } catch {
    return { error: 'Sem conexão com o servidor Supabase.' };
  }
}

export async function syncTeamsToSupabase(): Promise<void> {
  if (teamsSynced) return;
  teamsSynced = true;
  // public.teams is read-only for anonymous clients under RLS security hardening
}

export async function saveMatchResult(params: {
  profileId?: string | null;
  tournamentId?: string | null;
  homeTeamId: string;
  awayTeamId: string;
  homeScore: number;
  awayScore: number;
  homePossession: number;
  homeShots: number;
  awayShots: number;
  matchMode: string;
  penaltyHomeScore?: number | null;
  penaltyAwayScore?: number | null;
  penaltyWinner?: 'home' | 'away' | null;
}): Promise<{ ok: boolean; error?: string }> {
  const isUuid = Boolean(params.profileId && !params.profileId.startsWith('local-'));
  const won =
    params.homeScore > params.awayScore ||
    (params.homeScore === params.awayScore && params.penaltyWinner === 'home')
      ? 1
      : 0;
  const lost =
    params.homeScore < params.awayScore ||
    (params.homeScore === params.awayScore && params.penaltyWinner === 'away')
      ? 1
      : 0;
  const drew = won === 0 && lost === 0 ? 1 : 0;

  try {
    // Prefer atomic Postgres RPC when migration 001_security_hardening.sql is applied
    const { error: rpcErr } = await supabase.rpc('record_match_result', {
      p_profile_id: isUuid ? params.profileId : null,
      p_tournament_id:
        params.tournamentId && !params.tournamentId.startsWith('local-')
          ? params.tournamentId
          : null,
      p_home_team_id: params.homeTeamId,
      p_away_team_id: params.awayTeamId,
      p_home_score: params.homeScore,
      p_away_score: params.awayScore,
      p_home_possession: params.homePossession,
      p_home_shots: params.homeShots,
      p_away_shots: params.awayShots,
      p_match_mode: params.matchMode,
      p_penalty_home_score: params.penaltyHomeScore ?? null,
      p_penalty_away_score: params.penaltyAwayScore ?? null,
      p_penalty_winner: params.penaltyWinner ?? null,
    });
    if (!rpcErr) {
      return { ok: true };
    }

    // Legacy fallback before RPC migration
    const { error: insErr } = await supabase.from('matches').insert({
      profile_id: isUuid ? params.profileId : null,
      tournament_id:
        params.tournamentId && !params.tournamentId.startsWith('local-')
          ? params.tournamentId
          : null,
      home_team_id: params.homeTeamId,
      away_team_id: params.awayTeamId,
      home_score: params.homeScore,
      away_score: params.awayScore,
      home_possession: params.homePossession,
      home_shots: params.homeShots,
      away_shots: params.awayShots,
      match_mode: params.matchMode,
    });
    if (insErr) return { ok: false, error: insErr.message };

    if (isUuid && params.profileId) {
      const { data: prof } = await supabase
        .from('profiles')
        .select('wins, draws, losses, goals_scored')
        .eq('id', params.profileId)
        .single();

      if (prof) {
        await supabase
          .from('profiles')
          .update({
            wins: (prof.wins ?? 0) + won,
            draws: (prof.draws ?? 0) + drew,
            losses: (prof.losses ?? 0) + lost,
            goals_scored: (prof.goals_scored ?? 0) + params.homeScore,
          })
          .eq('id', params.profileId);
      }
    }
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Falha ao salvar partida no servidor.',
    };
  }
}

export async function fetchUserMatches(profileId: string): Promise<MatchHistoryRecord[]> {
  if (!profileId || profileId.startsWith('local-')) return [];
  try {
    const { data, error } = await supabase
      .from('matches')
      .select(
        'id, home_team_id, away_team_id, home_score, away_score, home_possession, home_shots, away_shots, match_mode, played_at'
      )
      .eq('profile_id', profileId)
      .order('played_at', { ascending: false })
      .limit(15);
    if (!error && data) return data as MatchHistoryRecord[];
  } catch {
    // ignore
  }
  return [];
}

export async function fetchGlobalRanking(): Promise<UserProfile[]> {
  try {
    // Try hardened public view first (no PII)
    const { data: viewData, error: viewErr } = await supabase
      .from('public_leaderboard')
      .select(PROFILE_PUBLIC_COLUMNS)
      .limit(20);
    if (!viewErr && viewData) return viewData as UserProfile[];

    const { data, error } = await supabase
      .from('profiles')
      .select(PROFILE_PUBLIC_COLUMNS)
      .order('wins', { ascending: false })
      .order('goals_scored', { ascending: false })
      .limit(20);
    if (!error && data) return data as UserProfile[];
  } catch {
    // ignore
  }
  return [];
}

export async function fetchUserTournaments(profileId: string): Promise<TournamentRecord[]> {
  try {
    const isUuid = profileId && !profileId.startsWith('local-');
    if (isUuid) {
      const { data, error } = await supabase
        .from('tournaments')
        .select('*')
        .eq('profile_id', profileId)
        .order('created_at', { ascending: false })
        .limit(10);
      if (!error && data) return data as TournamentRecord[];
    }
  } catch {
    // ignore
  }
  const local = readLocalTournament(profileId);
  return local ? [local] : [];
}

export async function refreshUserProfile(profileId: string): Promise<UserProfile | null> {
  if (!profileId || profileId.startsWith('local-')) return null;
  try {
    const { data, error } = await supabase
      .from('profiles')
      .select(PROFILE_PUBLIC_COLUMNS)
      .eq('id', profileId)
      .single();
    if (!error && data) return data as UserProfile;
  } catch {
    // ignore
  }
  return null;
}

function shuffle<T>(arr: T[], rng: () => number = Math.random): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function buildInitialBracket(
  chosenTeamId: string,
  rng: () => number = Math.random
): TournamentBracket {
  const userTeam = MT_TEAMS.find((t) => t.id === chosenTeamId) ?? MT_TEAMS[0];
  const sameRegion = MT_TEAMS.filter(
    (t) => t.id !== userTeam.id && t.region === userTeam.region
  );
  const fallbackPool = MT_TEAMS.filter((t) => t.id !== userTeam.id);
  const pool = sameRegion.length >= 7 ? sameRegion : fallbackPool;
  const others = shuffle(pool, rng).slice(0, 7);
  const all = shuffle([userTeam, ...others], rng);
  return {
    quartas: [
      { homeId: all[0].id, awayId: all[1].id },
      { homeId: all[2].id, awayId: all[3].id },
      { homeId: all[4].id, awayId: all[5].id },
      { homeId: all[6].id, awayId: all[7].id },
    ],
    semi: [],
    final: [],
  };
}

export function getTeamOverallRating(teamId: string): number {
  const team = MT_TEAMS.find((t) => t.id === teamId);
  if (!team) return 3.5;
  return (team.stars.attack + team.stars.midfield + team.stars.defense) / 3;
}

export function simulateCpuMatch(
  slot: TournamentMatchSlot,
  rng: () => number = Math.random
): TournamentMatchSlot {
  if (slot.winnerId) return slot;
  const homeRating = getTeamOverallRating(slot.homeId);
  const awayRating = getTeamOverallRating(slot.awayId);
  const diff = (homeRating - awayRating) * 0.45;
  const h = Math.max(0, Math.round(rng() * 2.6 + Math.max(0, diff)));
  let a = Math.max(0, Math.round(rng() * 2.6 + Math.max(0, -diff)));
  if (h === a) {
    const homeEdge = 0.5 + Math.max(-0.22, Math.min(0.22, diff * 0.25));
    const winnerId = rng() < homeEdge ? slot.homeId : slot.awayId;
    return {
      ...slot,
      homeScore: h,
      awayScore: a,
      penaltyHomeScore: winnerId === slot.homeId ? 5 : 4,
      penaltyAwayScore: winnerId === slot.awayId ? 5 : 4,
      winnerId,
    };
  }
  return {
    ...slot,
    homeScore: h,
    awayScore: a,
    winnerId: h > a ? slot.homeId : slot.awayId,
  };
}

export async function loadActiveTournament(
  profileId: string | null | undefined
): Promise<TournamentRecord | null> {
  try {
    const isUuid = profileId && !profileId.startsWith('local-');
    if (isUuid) {
      const { data, error } = await supabase
        .from('tournaments')
        .select('*')
        .eq('profile_id', profileId)
        .eq('status', 'active')
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      if (!error && data) return data as TournamentRecord;
    }
  } catch {
    // fallback to local
  }
  const local = readLocalTournament(profileId);
  return local && local.status === 'active' ? local : null;
}

export async function loadLatestTournament(
  profileId: string | null | undefined
): Promise<TournamentRecord | null> {
  try {
    const isUuid = profileId && !profileId.startsWith('local-');
    if (isUuid) {
      const { data, error } = await supabase
        .from('tournaments')
        .select('*')
        .eq('profile_id', profileId)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      if (!error && data && (data as TournamentRecord).status !== 'abandoned') {
        return data as TournamentRecord;
      }
    }
  } catch {
    // fallback to local
  }
  const local = readLocalTournament(profileId);
  return local && local.status !== 'abandoned' ? local : null;
}

export async function abandonTournament(
  profileId: string | null | undefined,
  tournamentId?: string | null
): Promise<void> {
  writeLocalTournament(profileId, null);
  try {
    if (tournamentId && !tournamentId.startsWith('local-')) {
      await supabase
        .from('tournaments')
        .update({ status: 'abandoned' })
        .eq('id', tournamentId);
    } else if (profileId && !profileId.startsWith('local-')) {
      await supabase
        .from('tournaments')
        .update({ status: 'abandoned' })
        .eq('profile_id', profileId)
        .eq('status', 'active');
    }
  } catch {
    // ignore
  }
}

export async function createTournamentInSupabase(
  profileId: string | null | undefined,
  chosenTeamId: string
): Promise<TournamentRecord> {
  const bracket = buildInitialBracket(chosenTeamId);
  const localRecord: TournamentRecord = {
    id: `local-copa-${Date.now()}`,
    name: 'Copa Mato Grosso de Várzea',
    chosen_team_id: chosenTeamId,
    current_stage: 'quartas',
    status: 'active',
    bracket_json: bracket,
    created_at: new Date().toISOString(),
  };

  try {
    const isUuid = profileId && !profileId.startsWith('local-');
    if (isUuid) {
      await supabase
        .from('tournaments')
        .update({ status: 'abandoned' })
        .eq('profile_id', profileId)
        .eq('status', 'active');

      const { data, error } = await supabase
        .from('tournaments')
        .insert({
          profile_id: profileId,
          name: 'Copa Mato Grosso de Várzea',
          chosen_team_id: chosenTeamId,
          current_stage: 'quartas',
          status: 'active',
          bracket_json: bracket,
        })
        .select('*')
        .single();

      if (!error && data) {
        writeLocalTournament(profileId, data as TournamentRecord);
        return data as TournamentRecord;
      }
    }
  } catch {
    // Fallback to local
  }
  writeLocalTournament(profileId, localRecord);
  return localRecord;
}

export async function advanceTournamentMatch(params: {
  tournamentId: string;
  profileId?: string | null;
  userHomeScore: number;
  userAwayScore: number;
  penaltyHomeScore?: number | null;
  penaltyAwayScore?: number | null;
  penaltyWinner?: 'home' | 'away' | null;
}): Promise<TournamentRecord | null> {
  const {
    tournamentId,
    profileId,
    userHomeScore,
    userAwayScore,
    penaltyHomeScore,
    penaltyAwayScore,
    penaltyWinner,
  } = params;
  let record: TournamentRecord | null = null;

  try {
    if (!tournamentId.startsWith('local-')) {
      const { data } = await supabase
        .from('tournaments')
        .select('*')
        .eq('id', tournamentId)
        .single();
      if (data) record = data as TournamentRecord;
    }
  } catch {}

  if (!record) {
    record = readLocalTournament(profileId);
  }

  if (!record || !record.bracket_json) return null;

  const bracket = { ...record.bracket_json };
  const userWon =
    userHomeScore > userAwayScore ||
    (userHomeScore === userAwayScore && penaltyWinner === 'home');

  let nextStage = record.current_stage;
  let nextStatus = record.status;
  const userTeamId = record.chosen_team_id;

  const updateUserSlot = (m: TournamentMatchSlot): TournamentMatchSlot => {
    const userIsHomeInSlot = m.homeId === userTeamId;
    const slotHomeScore = userIsHomeInSlot ? userHomeScore : userAwayScore;
    const slotAwayScore = userIsHomeInSlot ? userAwayScore : userHomeScore;
    const opponentId = userIsHomeInSlot ? m.awayId : m.homeId;
    return {
      ...m,
      homeScore: slotHomeScore,
      awayScore: slotAwayScore,
      penaltyHomeScore:
        penaltyHomeScore != null
          ? userIsHomeInSlot
            ? penaltyHomeScore
            : penaltyAwayScore ?? undefined
          : undefined,
      penaltyAwayScore:
        penaltyAwayScore != null
          ? userIsHomeInSlot
            ? penaltyAwayScore
            : penaltyHomeScore ?? undefined
          : undefined,
      winnerId: userWon ? userTeamId : opponentId,
    };
  };

  if (record.current_stage === 'quartas') {
    bracket.quartas = bracket.quartas.map((m) =>
      m.homeId === userTeamId || m.awayId === userTeamId
        ? updateUserSlot(m)
        : simulateCpuMatch(m)
    );
    if (userWon) {
      nextStage = 'semi';
      bracket.semi = [
        { homeId: bracket.quartas[0].winnerId!, awayId: bracket.quartas[1].winnerId! },
        { homeId: bracket.quartas[2].winnerId!, awayId: bracket.quartas[3].winnerId! },
      ];
    } else {
      nextStage = 'eliminated';
      nextStatus = 'eliminated';
    }
  } else if (record.current_stage === 'semi') {
    bracket.semi = bracket.semi.map((m) =>
      m.homeId === userTeamId || m.awayId === userTeamId
        ? updateUserSlot(m)
        : simulateCpuMatch(m)
    );
    if (userWon) {
      nextStage = 'final';
      bracket.final = [
        { homeId: bracket.semi[0].winnerId!, awayId: bracket.semi[1].winnerId! },
      ];
    } else {
      nextStage = 'eliminated';
      nextStatus = 'eliminated';
    }
  } else if (record.current_stage === 'final') {
    bracket.final = bracket.final.map((m) => updateUserSlot(m));
    bracket.championId = bracket.final[0].winnerId;
    nextStage = userWon ? 'champion' : 'eliminated';
    nextStatus = userWon ? 'completed' : 'eliminated';
  }

  const updated: TournamentRecord = {
    ...record,
    current_stage: nextStage,
    status: nextStatus,
    bracket_json: bracket,
  };

  // Keep finished tournament cached so CopaMTScreen shows champion/elimination summary
  writeLocalTournament(profileId, updated);

  try {
    if (!tournamentId.startsWith('local-')) {
      await supabase
        .from('tournaments')
        .update({
          current_stage: nextStage,
          status: nextStatus,
          bracket_json: bracket,
        })
        .eq('id', tournamentId);
    }
  } catch {}

  return updated;
}
