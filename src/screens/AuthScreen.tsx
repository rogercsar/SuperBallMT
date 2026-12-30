import React, { useEffect, useState } from 'react';
import { LogIn, UserPlus, Eye, EyeOff, KeyRound } from 'lucide-react';
import { MT_TEAMS, TEAM_REGIONS } from '../data/teams';
import {
  createGuestProfileId,
  loginUser,
  registerUser,
  resetUserPassword,
  restoreSessionProfile,
  UserProfile,
} from '../services/database';
import { audioManager } from '../components/AudioManager';
import { useGameStore } from '../store/gameStore';

const SAVED_IDENTIFIER_KEY = 'superball_saved_identifier';
const SAVED_REMEMBER_KEY = 'superball_remember_enabled';
const SAVED_PROFILE_KEY = 'superball_remembered_profile';
const SAVED_CRED_KEY = 'superball_saved_auth';

function encodeSecret(raw: string): string {
  try {
    return btoa(unescape(encodeURIComponent(raw)));
  } catch {
    return '';
  }
}

function decodeSecret(encoded: string): string {
  try {
    return decodeURIComponent(escape(atob(encoded)));
  } catch {
    return '';
  }
}

function saveRememberedLogin(identifier: string, password: string, profile: UserProfile) {
  try {
    const trimmed = identifier.trim();
    localStorage.setItem(SAVED_REMEMBER_KEY, '1');
    if (trimmed) localStorage.setItem(SAVED_IDENTIFIER_KEY, trimmed);
    if (password) localStorage.setItem(SAVED_CRED_KEY, encodeSecret(password));
    localStorage.setItem(SAVED_PROFILE_KEY, JSON.stringify(profile));
  } catch {
    // ignore storage errors
  }
}

function saveIdentifierOnly(identifier: string) {
  try {
    const trimmed = identifier.trim();
    if (trimmed) localStorage.setItem(SAVED_IDENTIFIER_KEY, trimmed);
    else localStorage.removeItem(SAVED_IDENTIFIER_KEY);
  } catch {
    // ignore
  }
}

function loadRememberedState(): {
  enabled: boolean;
  identifier: string;
  password: string;
  profile: UserProfile | null;
} {
  try {
    const flag = localStorage.getItem(SAVED_REMEMBER_KEY);
    const enabled = flag !== '0';
    const identifier = enabled ? localStorage.getItem(SAVED_IDENTIFIER_KEY) || '' : '';
    const rawCred = enabled ? localStorage.getItem(SAVED_CRED_KEY) || '' : '';
    const password = rawCred ? decodeSecret(rawCred) : '';
    let profile: UserProfile | null = null;
    if (enabled) {
      const raw = localStorage.getItem(SAVED_PROFILE_KEY);
      if (raw) profile = JSON.parse(raw) as UserProfile;
    }
    return { enabled, identifier, password, profile };
  } catch {
    return { enabled: true, identifier: '', password: '', profile: null };
  }
}

function clearRememberedLogin() {
  try {
    localStorage.setItem(SAVED_REMEMBER_KEY, '0');
    localStorage.removeItem(SAVED_IDENTIFIER_KEY);
    localStorage.removeItem(SAVED_PROFILE_KEY);
    localStorage.removeItem(SAVED_CRED_KEY);
  } catch {
    // ignore
  }
}

export const AuthScreen: React.FC = () => {
  const setScreen = useGameStore((s) => s.setScreen);
  const setCurrentProfile = useGameStore((s) => s.setCurrentProfile);
  const selectHomeTeam = useGameStore((s) => s.selectHomeTeam);

  const [mode, setMode] = useState<'login' | 'register' | 'forgot'>('login');
  const [identifier, setIdentifier] = useState('');
  const [username, setUsername] = useState('');
  const [fullName, setFullName] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [rememberedProfile, setRememberedProfile] = useState<UserProfile | null>(null);
  const [favoriteTeamId, setFavoriteTeamId] = useState(MT_TEAMS[0].id);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const saved = loadRememberedState();
    setRememberMe(saved.enabled);
    if (saved.identifier) setIdentifier(saved.identifier);
    if (saved.password) setPassword(saved.password);
    if (saved.profile) setRememberedProfile(saved.profile);

    if (saved.enabled) {
      restoreSessionProfile().then((sessionProfile) => {
        if (!active || !sessionProfile) return;
        saveRememberedLogin(saved.identifier || sessionProfile.username, saved.password, sessionProfile);
        setCurrentProfile(sessionProfile);
        if (sessionProfile.favorite_team_id) selectHomeTeam(sessionProfile.favorite_team_id);
        setScreen('TITLE');
      });
    }
    return () => {
      active = false;
    };
  }, [setCurrentProfile, selectHomeTeam, setScreen]);

  const handleQuickContinue = () => {
    if (!rememberedProfile) return;
    audioManager.playMenuConfirm();
    setCurrentProfile(rememberedProfile);
    if (rememberedProfile.favorite_team_id) selectHomeTeam(rememberedProfile.favorite_team_id);
    setScreen('TITLE');
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    setLoading(true);
    const res = await loginUser({ identifier, password });
    setLoading(false);
    if (res.error || !res.profile) {
      setErrorMsg(res.error || 'Erro ao entrar.');
      return;
    }
    if (rememberMe) saveRememberedLogin(identifier, password, res.profile);
    else clearRememberedLogin();
    audioManager.playMenuConfirm();
    setCurrentProfile(res.profile);
    if (res.profile.favorite_team_id) selectHomeTeam(res.profile.favorite_team_id);
    setScreen('TITLE');
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    setLoading(true);
    const res = await registerUser({
      username,
      fullName,
      birthDate,
      email,
      password,
      favoriteTeamId,
    });
    setLoading(false);
    if (res.error || !res.profile) {
      setErrorMsg(res.error || 'Erro ao cadastrar.');
      return;
    }
    if (rememberMe) saveRememberedLogin(username || email, password, res.profile);
    else clearRememberedLogin();
    audioManager.playMenuConfirm();
    setCurrentProfile(res.profile);
    selectHomeTeam(favoriteTeamId);
    setScreen('TITLE');
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    setLoading(true);
    const res = await resetUserPassword({ identifier });
    setLoading(false);
    if (res.error) {
      setErrorMsg(res.error);
      return;
    }
    audioManager.playMenuConfirm();
    setSuccessMsg('Enviamos um link de redefinição para seu e-mail.');
    setMode('login');
  };

  const handleGuest = () => {
    audioManager.playMenuClick();
    setCurrentProfile({
      id: createGuestProfileId(),
      username: 'Convidado MT',
      favorite_team_id: 'coxipo',
      wins: 0,
      draws: 0,
      losses: 0,
      goals_scored: 0,
    });
    setScreen('TITLE');
  };

  const inputStyle: React.CSSProperties = {
    width: '100%',
    padding: '10px 14px',
    borderRadius: 10,
    background: 'rgba(16, 41, 27, 0.72)',
    border: '1px solid rgba(255, 255, 255, 0.14)',
    color: '#fff',
    fontSize: 13,
    outline: 'none',
  };

  const renderPasswordField = (
    placeholder: string,
    autoCompleteValue: 'current-password' | 'new-password'
  ) => (
    <div style={{ position: 'relative' }}>
      <input
        type={showPassword ? 'text' : 'password'}
        placeholder={placeholder}
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        autoComplete={autoCompleteValue}
        style={{ ...inputStyle, paddingRight: 40 }}
        required
      />
      <button
        type="button"
        aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
        onClick={() => setShowPassword((v) => !v)}
        style={{
          position: 'absolute',
          right: 10,
          top: '50%',
          transform: 'translateY(-50%)',
          background: 'transparent',
          border: 'none',
          color: '#aeb9ad',
          cursor: 'pointer',
          display: 'flex',
        }}
      >
        {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
      </button>
    </div>
  );

  return (
    <div className="ui-backdrop auth-screen" style={{ zIndex: 35, padding: '24px 20px' }}>
      <div className="auth-logo" style={{ textAlign: 'center', flexShrink: 0 }}>
        <img src="/images/logo.png" alt="Superball MT - Futebol Amador" style={{ width: 'min(90vw, 460px)', height: 'clamp(160px, 26vh, 225px)', objectFit: 'contain' }} />
      </div>

      <div className="auth-content" style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: 0 }}>
        <div
          className="ui-surface ui-fade-up auth-card"
          style={{
            width: 'min(400px, 92vw)',
            padding: '22px 24px',
            display: 'flex',
            flexDirection: 'column',
            gap: 12,
          }}
        >
          <div role="tablist" style={{ display: 'flex', gap: 8, justifyContent: 'center' }}>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'login'}
              className={`ui-pill ${mode === 'login' ? 'ui-pill-primary' : ''}`}
              style={{ flex: 1 }}
              onClick={() => {
                audioManager.playMenuClick();
                setErrorMsg(null);
                setSuccessMsg(null);
                setMode('login');
              }}
            >
              <LogIn size={14} />
              <span>Entrar</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'register'}
              className={`ui-pill ${mode === 'register' ? 'ui-pill-primary' : ''}`}
              style={{ flex: 1 }}
              onClick={() => {
                audioManager.playMenuClick();
                setErrorMsg(null);
                setSuccessMsg(null);
                setMode('register');
              }}
            >
              <UserPlus size={14} />
              <span>Cadastrar</span>
            </button>
          </div>

          {errorMsg && <div role="alert" style={{ color: '#fca5a5', fontSize: 12, textAlign: 'center' }}>{errorMsg}</div>}
          {successMsg && <div style={{ color: '#86efac', fontSize: 12, textAlign: 'center' }}>{successMsg}</div>}

          {mode === 'login' && (
            <form onSubmit={handleLogin} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {rememberedProfile && rememberMe && (
                <button
                  type="button"
                  className="ui-pill ui-pill-primary"
                  style={{ justifyContent: 'center', padding: '9px 14px', fontSize: 13 }}
                  onClick={handleQuickContinue}
                >
                  <LogIn size={14} />
                  <span>Continuar como {rememberedProfile.username}</span>
                </button>
              )}
              <input
                type="text"
                placeholder="Apelido ou e-mail"
                value={identifier}
                onChange={(e) => {
                  const value = e.target.value;
                  setIdentifier(value);
                  if (rememberMe) saveIdentifierOnly(value);
                }}
                autoComplete="username"
                style={inputStyle}
                required
              />
              {renderPasswordField('Senha', 'current-password')}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <label
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                    fontSize: 12,
                    color: '#d6d3c4',
                    cursor: 'pointer',
                  }}
                >
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => {
                      const next = e.target.checked;
                      setRememberMe(next);
                      if (!next) {
                        setRememberedProfile(null);
                        clearRememberedLogin();
                      } else {
                        localStorage.setItem(SAVED_REMEMBER_KEY, '1');
                        if (identifier) saveIdentifierOnly(identifier);
                      }
                    }}
                    style={{ accentColor: '#e8b84b', width: 14, height: 14, cursor: 'pointer' }}
                  />
                  <span>Lembrar usuário</span>
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setErrorMsg(null);
                    setPassword('');
                    setMode('forgot');
                  }}
                  style={{
                    background: 'transparent',
                    border: 'none',
                    color: '#aeb9ad',
                    fontSize: 11,
                    cursor: 'pointer',
                  }}
                >
                  Esqueci minha senha
                </button>
              </div>
              <button type="submit" className="ui-pill ui-pill-green" disabled={loading}>
                <span>{loading ? 'Entrando...' : 'Entrar'}</span>
              </button>
            </form>
          )}

          {mode === 'register' && (
            <form onSubmit={handleRegister} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <input
                type="text"
                placeholder="Nome completo"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                autoComplete="name"
                style={inputStyle}
                required
              />
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                <input
                  type="text"
                  placeholder="Apelido"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  autoComplete="username"
                  style={inputStyle}
                  required
                />
                <input
                  type="date"
                  value={birthDate}
                  onChange={(e) => setBirthDate(e.target.value)}
                  autoComplete="bday"
                  style={{ ...inputStyle, colorScheme: 'dark' }}
                  required
                />
              </div>
              <input
                type="email"
                placeholder="E-mail"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="email"
                style={inputStyle}
                required
              />
              {renderPasswordField('Criar senha (mín. 6 caracteres)', 'new-password')}
              <select value={favoriteTeamId} onChange={(e) => setFavoriteTeamId(e.target.value)} style={inputStyle}>
                {TEAM_REGIONS.map((region) => (
                  <optgroup key={region} label={region}>
                    {MT_TEAMS.filter((t) => (t.region ?? 'Clássicos MT') === region).map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name} ({t.city})
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
              <button type="submit" className="ui-pill ui-pill-green" disabled={loading} style={{ marginTop: 2 }}>
                <span>{loading ? 'Cadastrando...' : 'Criar conta'}</span>
              </button>
            </form>
          )}

          {mode === 'forgot' && (
            <form onSubmit={handleResetPassword} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ fontSize: 13, color: '#e8b84b', fontWeight: 600, display: 'flex', alignItems: 'center', gap: 6 }}>
                <KeyRound size={15} />
                <span>Recuperar senha por e-mail</span>
              </div>
              <input
                type="email"
                placeholder="E-mail cadastrado"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                autoComplete="email"
                style={inputStyle}
                required
              />
              <div style={{ display: 'flex', gap: 8 }}>
                <button type="button" className="ui-pill" style={{ flex: 1 }} onClick={() => setMode('login')}>
                  Voltar
                </button>
                <button type="submit" className="ui-pill ui-pill-green" disabled={loading} style={{ flex: 1 }}>
                  {loading ? 'Enviando...' : 'Enviar link'}
                </button>
              </div>
            </form>
          )}

          <button
            type="button"
            onClick={handleGuest}
            style={{
              background: 'transparent',
              border: 'none',
              color: '#aeb9ad',
              fontSize: 12,
              cursor: 'pointer',
              marginTop: 2,
            }}
          >
            Entrar como Convidado
          </button>
        </div>
      </div>

      <div className="auth-footer" style={{ textAlign: 'center', fontSize: 11, color: '#839687' }}>© 2026 KODEI SISTEMAS</div>
    </div>
  );
};
