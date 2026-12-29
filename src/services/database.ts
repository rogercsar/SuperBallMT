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

export interface TournamentRecord {
  id: string;
  name: string;
  chosen_team_id: string;
  current_stage: string;
  status: string;
  created_at: string;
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

export async function createTournamentInSupabase(
  profileId: string | null | undefined,
  chosenTeamId: string
): Promise<string | null> {
  try {
    const isUuid = profileId && !profileId.startsWith('local-');
    const { data, error } = await supabase
      .from('tournaments')
      .insert({
        profile_id: isUuid ? profileId : null,
        name: 'Copa Mato Grosso de Várzea',
        chosen_team_id: chosenTeamId,
        current_stage: 'quartas',
        status: 'active',
      })
      .select('id')
      .single();

    if (!error && data) return data.id as string;
  } catch {
    // Ignore if offline
  }
  return null;
}
