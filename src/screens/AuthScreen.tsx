import React, { useState } from 'react';
import { LogIn, UserPlus, UserCheck } from 'lucide-react';
import { MT_TEAMS } from '../data/teams';
import { loginUser, registerUser } from '../services/database';
import { audioManager } from '../components/AudioManager';
import { useGameStore } from '../store/gameStore';

export const AuthScreen: React.FC = () => {
  const setScreen = useGameStore((s) => s.setScreen);
  const setCurrentProfile = useGameStore((s) => s.setCurrentProfile);
  const selectHomeTeam = useGameStore((s) => s.selectHomeTeam);

  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [identifier, setIdentifier] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [favoriteTeamId, setFavoriteTeamId] = useState(MT_TEAMS[0].id);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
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
    setLoading(true);
    const res = await registerUser({ username, email, password, favoriteTeamId });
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

  return (
    <div className="ps2-backdrop" style={{ zIndex: 35, justifyContent: 'space-between' }}>
      <div className="ps2-top-bar">
        <span className="font-display" style={{ fontSize: 12, color: '#38bdf8' }}>
          CONTA DO JOGADOR
        </span>
        <h2 className="font-display" style={{ fontSize: 20, color: '#facc15' }}>
          SUPERBALL MT — ACESSO
        </h2>
        <span className="font-display" style={{ fontSize: 11, color: '#22c55e' }}>
          SUPABASE SYNC
        </span>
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

          {mode === 'login' ? (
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
                  style={inputStyle}
                  required
                />
              </div>

              <div>
                <div style={{ fontSize: 11, color: '#94a3b8', marginBottom: 4, fontWeight: 700 }}>
                  SENHA
                </div>
                <input
                  type="password"
                  placeholder="Sua senha"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  style={inputStyle}
                  required
                />
              </div>

              <button type="submit" className="bp-btn bp-btn-green" disabled={loading} style={{ marginTop: 4 }}>
                <LogIn size={16} />
                <span>{loading ? 'ENTRANDO...' : 'ENTRAR NO JOGO'}</span>
              </button>
            </form>
          ) : (
            <form onSubmit={handleRegister} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div>
                <div style={{ fontSize: 11, color: '#94a3b8', marginBottom: 4, fontWeight: 700 }}>
                  APELIDO (USERNAME)
                </div>
                <input
                  type="text"
                  placeholder="Ex: Cuiabano10"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  style={inputStyle}
                  required
                />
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
                  style={inputStyle}
                  required
                />
              </div>

              <div>
                <div style={{ fontSize: 11, color: '#94a3b8', marginBottom: 4, fontWeight: 700 }}>
                  SENHA
                </div>
                <input
                  type="password"
                  placeholder="Crie uma senha"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  style={inputStyle}
                  required
                />
              </div>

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

      <div className="ps2-footer-bar">
        <span>CADASTRO & LOGIN • SALVAMENTO NA NUVEM</span>
        <span style={{ color: '#94a3b8' }}>© 2026 KODEI SISTEMAS</span>
      </div>
    </div>
  );
};
