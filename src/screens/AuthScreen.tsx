import React, { useState } from 'react';
import { LogIn, UserPlus, UserCheck, Eye, EyeOff, KeyRound } from 'lucide-react';
import { MT_TEAMS } from '../data/teams';
import { loginUser, registerUser, resetUserPassword } from '../services/database';
import { audioManager } from '../components/AudioManager';
import { useGameStore } from '../store/gameStore';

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
  const [favoriteTeamId, setFavoriteTeamId] = useState(MT_TEAMS[0].id);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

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

    audioManager.playMenuConfirm();
    setCurrentProfile(res.profile);
    if (res.profile.favorite_team_id) {
      selectHomeTeam(res.profile.favorite_team_id);
    }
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
    setSuccessMsg('Senha redefinida com sucesso! Faça login.');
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
    padding: '10px 12px',
    background: 'rgba(2, 6, 23, 0.9)',
    border: '1.5px solid rgba(56, 189, 248, 0.55)',
    color: '#fff',
    fontSize: 14,
    outline: 'none',
  };

  const renderPasswordField = (
    label: string,
    placeholder: string,
    autoCompleteValue: 'current-password' | 'new-password'
  ) => (
    <div>
      <div style={{ fontSize: 11, color: '#94a3b8', marginBottom: 4, fontWeight: 700 }}>
        {label}
      </div>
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
          title={showPassword ? 'Ocultar senha' : 'Visualizar senha'}
          style={{
            position: 'absolute',
            right: 8,
            top: '50%',
            transform: 'translateY(-50%)',
            background: 'transparent',
            border: 'none',
            color: '#94a3b8',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            padding: 4,
          }}
        >
          {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
        </button>
      </div>
    </div>
  );

  return (
    <div className="ps2-backdrop" style={{ zIndex: 35, justifyContent: 'space-between' }}>
      <div className="ps2-top-bar" style={{ justifyContent: 'center' }}>
        <h2 className="font-display" style={{ fontSize: 20, color: '#facc15', textAlign: 'center' }}>
          SUPERBALL MT — ACESSO
        </h2>
      </div>

      <div
        style={{
          flex: 1,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: 16,
          minHeight: 0,
        }}
      >
        <div
          className="ps2-panel animate-slide-up"
          style={{
            width: 'min(440px, 94vw)',
            padding: '22px 26px',
            display: 'flex',
            flexDirection: 'column',
            gap: 14,
          }}
        >
          {/* Mode Tabs */}
          <div style={{ display: 'flex', gap: 10 }}>
            <button
              type="button"
              className={`bp-btn ${mode === 'login' ? 'bp-btn-primary' : ''}`}
              style={{ flex: 1, padding: '8px 10px', fontSize: 13 }}
              onClick={() => {
                audioManager.playMenuClick();
                setErrorMsg(null);
                setSuccessMsg(null);
                setMode('login');
              }}
            >
              <LogIn size={15} />
              <span>ENTRAR</span>
            </button>
            <button
              type="button"
              className={`bp-btn ${mode === 'register' ? 'bp-btn-primary' : ''}`}
              style={{ flex: 1, padding: '8px 10px', fontSize: 13 }}
              onClick={() => {
                audioManager.playMenuClick();
                setErrorMsg(null);
                setSuccessMsg(null);
                setMode('register');
              }}
            >
              <UserPlus size={15} />
              <span>CADASTRAR</span>
            </button>
          </div>

          {errorMsg && (
            <div
              style={{
                padding: '8px 12px',
                background: 'rgba(239, 68, 68, 0.22)',
                border: '1px solid #ef4444',
                color: '#fecaca',
                fontSize: 12,
                fontWeight: 600,
              }}
            >
              {errorMsg}
            </div>
          )}

          {successMsg && (
            <div
              style={{
                padding: '8px 12px',
                background: 'rgba(34, 197, 94, 0.22)',
                border: '1px solid #22c55e',
                color: '#bbf7d0',
                fontSize: 12,
                fontWeight: 600,
              }}
            >
              {successMsg}
            </div>
          )}

          {mode === 'login' && (
            <form onSubmit={handleLogin} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div>
                <div style={{ fontSize: 11, color: '#94a3b8', marginBottom: 4, fontWeight: 700 }}>
                  APELIDO OU E-MAIL
                </div>
                <input
                  type="text"
                  placeholder="Ex: Cuiabano10 ou email@exemplo.com"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  autoComplete="username"
                  style={inputStyle}
                  required
                />
              </div>

              {renderPasswordField('SENHA', 'Sua senha', 'current-password')}

              <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: -4 }}>
                <button
                  type="button"
                  onClick={() => {
                    audioManager.playMenuClick();
                    setErrorMsg(null);
                    setSuccessMsg(null);
                    setPassword('');
                    setMode('forgot');
                  }}
                  style={{
                    background: 'transparent',
                    border: 'none',
                    color: '#38bdf8',
                    fontSize: 12,
                    cursor: 'pointer',
                    textDecoration: 'underline',
                  }}
                >
                  Esqueci minha senha
                </button>
              </div>

              <button type="submit" className="bp-btn bp-btn-green" disabled={loading}>
                <LogIn size={16} />
                <span>{loading ? 'ENTRANDO...' : 'ENTRAR NO JOGO'}</span>
              </button>
            </form>
          )}

          {mode === 'register' && (
            <form onSubmit={handleRegister} style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
              <div>
                <div style={{ fontSize: 11, color: '#94a3b8', marginBottom: 4, fontWeight: 700 }}>
                  NOME COMPLETO
                </div>
                <input
                  type="text"
                  placeholder="Seu nome completo"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  autoComplete="name"
                  style={inputStyle}
                  required
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <div>
                  <div style={{ fontSize: 11, color: '#94a3b8', marginBottom: 4, fontWeight: 700 }}>
                    APELIDO (USERNAME)
                  </div>
                  <input
                    type="text"
                    placeholder="Ex: Cuiabano10"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    autoComplete="username"
                    style={inputStyle}
                    required
                  />
                </div>

                <div>
                  <div style={{ fontSize: 11, color: '#94a3b8', marginBottom: 4, fontWeight: 700 }}>
                    DATA DE NASCIMENTO
                  </div>
                  <input
                    type="date"
                    value={birthDate}
                    onChange={(e) => setBirthDate(e.target.value)}
                    autoComplete="bday"
                    style={{ ...inputStyle, colorScheme: 'dark' }}
                    required
                  />
                </div>
              </div>

              <div>
                <div style={{ fontSize: 11, color: '#94a3b8', marginBottom: 4, fontWeight: 700 }}>
                  E-MAIL
                </div>
                <input
                  type="email"
                  placeholder="seu@email.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  autoComplete="email"
                  style={inputStyle}
                  required
                />
              </div>

              {renderPasswordField('SENHA', 'Crie uma senha', 'new-password')}

              <div>
                <div style={{ fontSize: 11, color: '#94a3b8', marginBottom: 4, fontWeight: 700 }}>
                  TIME DO CORAÇÃO (MT)
                </div>
                <select
                  value={favoriteTeamId}
                  onChange={(e) => setFavoriteTeamId(e.target.value)}
                  style={inputStyle}
                >
                  {MT_TEAMS.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name} ({t.city})
                    </option>
                  ))}
                </select>
              </div>

              <button type="submit" className="bp-btn bp-btn-green" disabled={loading} style={{ marginTop: 4 }}>
                <UserPlus size={16} />
                <span>{loading ? 'CADASTRANDO...' : 'CRIAR CONTA E JOGAR'}</span>
              </button>
            </form>
          )}

          {mode === 'forgot' && (
            <form onSubmit={handleResetPassword} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div className="font-display" style={{ fontSize: 15, color: '#facc15', display: 'flex', alignItems: 'center', gap: 6 }}>
                <KeyRound size={16} />
                <span>REDEFINIR SENHA</span>
              </div>

              <div>
                <div style={{ fontSize: 11, color: '#94a3b8', marginBottom: 4, fontWeight: 700 }}>
                  APELIDO OU E-MAIL CADASTRADO
                </div>
                <input
                  type="text"
                  placeholder="Ex: Cuiabano10 ou email@exemplo.com"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  autoComplete="username"
                  style={inputStyle}
                  required
                />
              </div>

              {renderPasswordField('NOVA SENHA', 'Digite sua nova senha', 'new-password')}

              <div style={{ display: 'flex', gap: 10 }}>
                <button
                  type="button"
                  className="bp-btn"
                  style={{ flex: 1 }}
                  onClick={() => {
                    audioManager.playMenuClick();
                    setErrorMsg(null);
                    setMode('login');
                  }}
                >
                  <span>VOLTAR</span>
                </button>
                <button type="submit" className="bp-btn bp-btn-green" disabled={loading} style={{ flex: 1 }}>
                  <span>{loading ? 'SALVANDO...' : 'SALVAR SENHA'}</span>
                </button>
              </div>
            </form>
          )}

          <div
            style={{
              borderTop: '1px solid rgba(56,189,248,0.28)',
              paddingTop: 10,
              display: 'flex',
              justifyContent: 'center',
            }}
          >
            <button
              type="button"
              onClick={handleGuest}
              style={{
                background: 'transparent',
                border: 'none',
                color: '#94a3b8',
                fontSize: 12,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                textDecoration: 'underline',
              }}
            >
              <UserCheck size={14} />
              <span>Entrar rápido como Convidado</span>
            </button>
          </div>
        </div>
      </div>

      <div className="ps2-footer-bar" style={{ justifyContent: 'center' }}>
        <span style={{ color: '#94a3b8', textAlign: 'center' }}>© 2026 KODEI SISTEMAS</span>
      </div>
    </div>
  );
};
