import React, { useEffect, useState } from 'react';
import { LogIn, UserPlus, Eye, EyeOff, KeyRound, Zap } from 'lucide-react';
import { MT_TEAMS } from '../data/teams';
import { loginUser, registerUser, resetUserPassword } from '../services/database';
import { audioManager } from '../components/AudioManager';
import { useGameStore } from '../store/gameStore';

const SAVED_AUTH_KEY = 'superball_saved_auth';

function saveCredentials(identifier: string, password: string) {
  try {
    const payload = btoa(unescape(encodeURIComponent(JSON.stringify({ identifier, password }))));
    localStorage.setItem(SAVED_AUTH_KEY, payload);
  } catch {
    // ignore storage errors
  }
}

function loadCredentials(): { identifier: string; password: string } | null {
  try {
    const raw = localStorage.getItem(SAVED_AUTH_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(decodeURIComponent(escape(atob(raw))));
    if (parsed && typeof parsed.identifier === 'string' && typeof parsed.password === 'string') {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

function clearCredentials() {
  try {
    localStorage.removeItem(SAVED_AUTH_KEY);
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
  const [hasSavedAccess, setHasSavedAccess] = useState(false);
  const [favoriteTeamId, setFavoriteTeamId] = useState(MT_TEAMS[0].id);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    const saved = loadCredentials();
    if (saved) {
      setIdentifier(saved.identifier);
      setPassword(saved.password);
      setRememberMe(true);
      setHasSavedAccess(true);
    }
  }, []);

  const performLogin = async (loginId: string, loginPass: string) => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setLoading(true);
    const res = await loginUser({ identifier: loginId, password: loginPass });
    setLoading(false);
    if (res.error || !res.profile) {
      setErrorMsg(res.error || 'Erro ao entrar.');
      return;
    }
    if (rememberMe) {
      saveCredentials(loginId, loginPass);
    } else {
      clearCredentials();
    }
    audioManager.playMenuConfirm();
    setCurrentProfile(res.profile);
    if (res.profile.favorite_team_id) selectHomeTeam(res.profile.favorite_team_id);
    setScreen('TITLE');
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    await performLogin(identifier, password);
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    setLoading(true);
    const res = await registerUser({ username, fullName, birthDate, email, password, favoriteTeamId });
    setLoading(false);
    if (res.error || !res.profile) {
      setErrorMsg(res.error || 'Erro ao cadastrar.');
      return;
    }
    if (rememberMe) {
      saveCredentials(username || email, password);
    }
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
    const res = await resetUserPassword({ identifier, newPassword: password });
    setLoading(false);
    if (res.error) {
      setErrorMsg(res.error);
      return;
    }
    audioManager.playMenuConfirm();
    setPassword('');
    setSuccessMsg('Senha redefinida! Faça login.');
    setMode('login');
  };

  const handleGuest = () => {
    audioManager.playMenuClick();
    setCurrentProfile({
      id: 'local-convidado',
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
    background: 'rgba(15, 23, 42, 0.72)',
    border: '1px solid rgba(255, 255, 255, 0.14)',
    color: '#fff',
    fontSize: 13,
    outline: 'none',
  };

  const renderPasswordField = (placeholder: string, autoCompleteValue: 'current-password' | 'new-password') => (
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
        onClick={() => setShowPassword((v) => !v)}
        style={{
          position: 'absolute',
          right: 10,
          top: '50%',
          transform: 'translateY(-50%)',
          background: 'transparent',
          border: 'none',
          color: '#94a3b8',
          cursor: 'pointer',
          display: 'flex',
        }}
      >
        {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
      </button>
    </div>
  );

  return (
    <div className="ui-backdrop" style={{ zIndex: 35, padding: '24px 20px' }}>
      <div style={{ textAlign: 'center' }}>
        <h2 className="font-display" style={{ fontSize: 28, color: '#facc15', letterSpacing: 2 }}>
          SUPERBALL MT
        </h2>
      </div>

      <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: 0 }}>
        <div
          className="ui-surface ui-fade-up"
          style={{
            width: 'min(400px, 92vw)',
            padding: '22px 24px',
            display: 'flex',
            flexDirection: 'column',
            gap: 12,
          }}
        >
          {/* Minimal Pill Tabs */}
          <div style={{ display: 'flex', gap: 8, justifyContent: 'center' }}>
            <button
              type="button"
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

          {errorMsg && <div style={{ color: '#fca5a5', fontSize: 12, textAlign: 'center' }}>{errorMsg}</div>}
          {successMsg && <div style={{ color: '#86efac', fontSize: 12, textAlign: 'center' }}>{successMsg}</div>}

          {mode === 'login' && (
            <form onSubmit={handleLogin} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {hasSavedAccess && identifier && password && (
                <button
                  type="button"
                  className="ui-pill ui-pill-primary"
                  disabled={loading}
                  onClick={() => performLogin(identifier, password)}
                  style={{ width: '100%' }}
                >
                  <Zap size={14} />
                  <span>Acesso rápido: {identifier}</span>
                </button>
              )}
              <input
                type="text"
                placeholder="Apelido ou e-mail"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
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
                    color: '#cbd5e1',
                    cursor: 'pointer',
                    userSelect: 'none',
                  }}
                >
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => {
                      const next = e.target.checked;
                      setRememberMe(next);
                      if (!next) {
                        clearCredentials();
                        setHasSavedAccess(false);
                      }
                    }}
                    style={{ accentColor: '#facc15', width: 14, height: 14, cursor: 'pointer' }}
                  />
                  <span>Lembrar acesso</span>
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
                    color: '#94a3b8',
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
              {renderPasswordField('Criar senha', 'new-password')}
              <select value={favoriteTeamId} onChange={(e) => setFavoriteTeamId(e.target.value)} style={inputStyle}>
                {MT_TEAMS.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} ({t.city})
                  </option>
                ))}
              </select>
              <button type="submit" className="ui-pill ui-pill-green" disabled={loading} style={{ marginTop: 2 }}>
                <span>{loading ? 'Cadastrando...' : 'Criar conta'}</span>
              </button>
            </form>
          )}

          {mode === 'forgot' && (
            <form onSubmit={handleResetPassword} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ fontSize: 13, color: '#facc15', fontWeight: 600, display: 'flex', alignItems: 'center', gap: 6 }}>
                <KeyRound size={15} />
                <span>Redefinir senha</span>
              </div>
              <input
                type="text"
                placeholder="Apelido ou e-mail cadastrado"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                autoComplete="username"
                style={inputStyle}
                required
              />
              {renderPasswordField('Nova senha', 'new-password')}
              <div style={{ display: 'flex', gap: 8 }}>
                <button type="button" className="ui-pill" style={{ flex: 1 }} onClick={() => setMode('login')}>
                  Voltar
                </button>
                <button type="submit" className="ui-pill ui-pill-green" disabled={loading} style={{ flex: 1 }}>
                  {loading ? 'Salvando...' : 'Salvar'}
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
              color: '#94a3b8',
              fontSize: 12,
              cursor: 'pointer',
              marginTop: 2,
            }}
          >
            Entrar como Convidado
          </button>
        </div>
      </div>

      <div style={{ textAlign: 'center', fontSize: 11, color: '#64748b' }}>© 2026 KODEI SISTEMAS</div>
    </div>
  );
};
