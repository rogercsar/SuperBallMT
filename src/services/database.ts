import { MT_TEAMS } from '../data/teams';
import { supabase } from '../lib/supabase';

export interface UserProfile {
  id: string;
  username: string;
  full_name?: string;
  birth_date?: string;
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
  home_possession: number;
  home_shots: number;
  away_shots: number;
  match_mode: string;
  played_at: string;
}

let teamsSynced = false;

async function hashPassword(password: string): Promise<string> {
  try {
    const enc = new TextEncoder().encode(password);
    const buf = await crypto.subtle.digest('SHA-256', enc);
    return Array.from(new Uint8Array(buf))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  } catch {
    return password;
  }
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
  const passwordHash = await hashPassword(params.password);

  try {
    const { data: existing } = await supabase
      .from('profiles')
      .select('id')
      .or(`username.eq.${username},email.eq.${email}`)
      .maybeSingle();

    if (existing) {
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
      .select()
      .single();

    if (!error && created) {
      return { profile: created as UserProfile };
    }
    return { error: error?.message || 'Erro ao cadastrar no banco.' };
  } catch {
    return {
      profile: {
        id: `local-${username.toLowerCase()}`,
        username,
        full_name: fullName,
        birth_date: birthDate,
        favorite_team_id: params.favoriteTeamId,
        wins: 0,
        draws: 0,
        losses: 0,
        goals_scored: 0,
      },
    };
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
  const passwordHash = await hashPassword(params.password);

  try {
    const { data: found, error } = await supabase
      .from('profiles')
      .select('*')
      .or(`username.eq.${idClean},email.eq.${idClean.toLowerCase()}`)
      .maybeSingle();

    if (error) {
      return { error: 'Erro ao consultar o banco Supabase.' };
    }
    if (!found) {
      return { error: 'Usuário não encontrado. Faça seu cadastro!' };
    }
    if (found.password_hash && found.password_hash !== passwordHash) {
      return { error: 'Senha incorreta.' };
    }
    return { profile: found as UserProfile };
  } catch {
    return { error: 'Sem conexão com o servidor Supabase.' };
  }
}

export async function resetUserPassword(params: {
  identifier: string;
  newPassword: string;
}): Promise<{ ok?: boolean; error?: string }> {
  const idClean = params.identifier.trim();
  if (!idClean || !params.newPassword) {
    return { error: 'Informe seu apelido/e-mail e a nova senha.' };
  }
  const passwordHash = await hashPassword(params.newPassword);

  try {
    const { data: found, error } = await supabase
      .from('profiles')
      .select('id')
      .or(`username.eq.${idClean},email.eq.${idClean.toLowerCase()}`)
      .maybeSingle();

    if (error || !found) {
      return { error: 'Usuário ou e-mail não encontrado.' };
    }

    const { error: updErr } = await supabase
      .from('profiles')
      .update({ password_hash: passwordHash })
      .eq('id', found.id);

    if (updErr) {
      return { error: 'Erro ao atualizar a senha.' };
    }
    return { ok: true };
  } catch {
    return { error: 'Sem conexão com o servidor Supabase.' };
  }
}

export async function syncTeamsToSupabase(): Promise<void> {
  if (teamsSynced) return;
  teamsSynced = true;
  try {
    const rows = MT_TEAMS.map((t) => ({
      id: t.id,
      name: t.name,
      short_name: t.shortName,
      city: t.city,
      stadium: t.stadium,
      default_formation: t.defaultFormation,
      attack_stars: t.stars.attack,
      midfield_stars: t.stars.midfield,
      defense_stars: t.stars.defense,
      primary_color: t.crest.primary,
      secondary_color: t.crest.secondary,
    }));
    await supabase.from('teams').upsert(rows, { onConflict: 'id' });
  } catch {
    // Graceful fallback if offline or schema not applied yet
  }
}

export async function loginOrCreateProfile(
  username: string,
  favoriteTeamId = 'coxipo'
): Promise<UserProfile | null> {
  const cleanName = username.trim();
  if (!cleanName) return null;

  try {
    const { data: existing } = await supabase
      .from('profiles')
      .select('*')
      .eq('username', cleanName)
      .maybeSingle();

    if (existing) {
      return existing as UserProfile;
    }

    const { data: created, error } = await supabase
      .from('profiles')
      .insert({
        username: cleanName,
        favorite_team_id: favoriteTeamId,
      })
      .select()
      .single();

    if (!error && created) {
      return created as UserProfile;
    }
  } catch {
    // Fallback local profile if table isn't created yet
  }

  return {
    id: `local-${cleanName.toLowerCase()}`,
    username: cleanName,
    favorite_team_id: favoriteTeamId,
    wins: 0,
    draws: 0,
    losses: 0,
    goals_scored: 0,
  };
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
}): Promise<void> {
  try {
    const isUuid = params.profileId && !params.profileId.startsWith('local-');
    await supabase.from('matches').insert({
      profile_id: isUuid ? params.profileId : null,
      tournament_id: params.tournamentId ?? null,
      home_team_id: params.homeTeamId,
      away_team_id: params.awayTeamId,
      home_score: params.homeScore,
      away_score: params.awayScore,
      home_possession: params.homePossession,
      home_shots: params.homeShots,
      away_shots: params.awayShots,
      match_mode: params.matchMode,
    });

    if (isUuid && params.profileId) {
      const { data: prof } = await supabase
        .from('profiles')
        .select('wins, draws, losses, goals_scored')
        .eq('id', params.profileId)
        .single();

      if (prof) {
        const won = params.homeScore > params.awayScore ? 1 : 0;
        const drew = params.homeScore === params.awayScore ? 1 : 0;
        const lost = params.homeScore < params.awayScore ? 1 : 0;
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
  } catch {
    // Non-blocking save
  }
}

export async function fetchUserMatches(profileId: string): Promise<MatchHistoryRecord[]> {
  if (!profileId || profileId.startsWith('local-')) return [];
  try {
    const { data, error } = await supabase
      .from('matches')
      .select('id, home_team_id, away_team_id, home_score, away_score, home_possession, home_shots, away_shots, match_mode, played_at')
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
    const { data, error } = await supabase
      .from('profiles')
      .select('id, username, full_name, favorite_team_id, wins, draws, losses, goals_scored')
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
  try {
    const raw = localStorage.getItem(LOCAL_TOURNAMENT_KEY);
    if (raw) return [JSON.parse(raw) as TournamentRecord];
  } catch {
    // ignore
  }
  return [];
}

export async function refreshUserProfile(profileId: string): Promise<UserProfile | null> {
  if (!profileId || profileId.startsWith('local-')) return null;
  try {
    const { data, error } = await supabase
      .from('profiles')
      .select('id, username, full_name, favorite_team_id, wins, draws, losses, goals_scored')
      .eq('id', profileId)
      .single();
    if (!error && data) return data as UserProfile;
  } catch {
    // ignore
  }
  return null;
}

const LOCAL_TOURNAMENT_KEY = 'superball_active_tournament';

export function buildInitialBracket(chosenTeamId: string): TournamentBracket {
  const userTeam = MT_TEAMS.find((t) => t.id === chosenTeamId) ?? MT_TEAMS[0];
  const others = MT_TEAMS.filter((t) => t.id !== userTeam.id);
  return {
    quartas: [
      { homeId: userTeam.id, awayId: others[0].id },
      { homeId: others[1].id, awayId: others[2].id },
      { homeId: others[3].id, awayId: others[4].id },
      { homeId: others[5].id, awayId: others[6].id },
    ],
    semi: [],
    final: [],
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
  try {
    const raw = localStorage.getItem(LOCAL_TOURNAMENT_KEY);
    if (raw) return JSON.parse(raw) as TournamentRecord;
  } catch {
    // ignore
  }
  return null;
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
      // Mark previous active tournaments as abandoned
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
        try {
          localStorage.setItem(LOCAL_TOURNAMENT_KEY, JSON.stringify(data));
        } catch {}
        return data as TournamentRecord;
      }
    }
  } catch {
    // Fallback to local
  }
  try {
    localStorage.setItem(LOCAL_TOURNAMENT_KEY, JSON.stringify(localRecord));
  } catch {}
  return localRecord;
}

function simulateCpuMatch(slot: TournamentMatchSlot): TournamentMatchSlot {
  if (slot.winnerId) return slot;
  const h = Math.floor(Math.random() * 3);
  let a = Math.floor(Math.random() * 3);
  if (h === a) a = (a + 1) % 3;
  return {
    ...slot,
    homeScore: h,
    awayScore: a,
    winnerId: h > a ? slot.homeId : slot.awayId,
  };
}

export async function advanceTournamentMatch(params: {
  tournamentId: string;
  userHomeScore: number;
  userAwayScore: number;
  penaltyWinner?: 'home' | 'away' | null;
}): Promise<TournamentRecord | null> {
  const { tournamentId, userHomeScore, userAwayScore, penaltyWinner } = params;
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
    try {
      const raw = localStorage.getItem(LOCAL_TOURNAMENT_KEY);
      if (raw) record = JSON.parse(raw) as TournamentRecord;
    } catch {}
  }

  if (!record || !record.bracket_json) return null;

  const bracket = { ...record.bracket_json };
  const userWon =
    userHomeScore > userAwayScore ||
    (userHomeScore === userAwayScore && penaltyWinner === 'home');

  let nextStage = record.current_stage;
  let nextStatus = record.status;
  const userTeamId = record.chosen_team_id;

  if (record.current_stage === 'quartas') {
    bracket.quartas = bracket.quartas.map((m) => {
      if (m.homeId === userTeamId || m.awayId === userTeamId) {
        return {
          ...m,
          homeScore: userHomeScore,
          awayScore: userAwayScore,
          winnerId: userWon ? userTeamId : m.awayId === userTeamId ? m.homeId : m.awayId,
        };
      }
      return simulateCpuMatch(m);
    });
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
    bracket.semi = bracket.semi.map((m) => {
      if (m.homeId === userTeamId || m.awayId === userTeamId) {
        return {
          ...m,
          homeScore: userHomeScore,
          awayScore: userAwayScore,
          winnerId: userWon ? userTeamId : m.awayId === userTeamId ? m.homeId : m.awayId,
        };
      }
      return simulateCpuMatch(m);
    });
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
    bracket.final = bracket.final.map((m) => ({
      ...m,
      homeScore: userHomeScore,
      awayScore: userAwayScore,
      winnerId: userWon ? userTeamId : m.awayId === userTeamId ? m.homeId : m.awayId,
    }));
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

  try {
    if (nextStatus === 'active') {
      localStorage.setItem(LOCAL_TOURNAMENT_KEY, JSON.stringify(updated));
    } else {
      localStorage.removeItem(LOCAL_TOURNAMENT_KEY);
    }
  } catch {}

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
