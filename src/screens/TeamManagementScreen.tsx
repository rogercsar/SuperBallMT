import React, { useEffect, useState } from 'react';
import { Play, Users, LayoutGrid, Shirt, CloudSun, ArrowRightLeft } from 'lucide-react';
import { FORMATION_LIST, FORMATIONS } from '../data/formations';
import { SKY_OPTIONS } from '../data/skys';
import { PlayerPosition, getTeamById } from '../data/teams';
import { TeamCrest } from '../components/TeamCrest';
import { audioManager } from '../components/AudioManager';
import { useGameStore } from '../store/gameStore';

type StrategyTab = 'escalacao' | 'formacao' | 'estadio';

const POS_COLORS: Record<PlayerPosition, string> = {
  GOL: '#facc15',
  DEF: '#38bdf8',
  MEI: '#22c55e',
  ATA: '#ef4444',
};

export const TeamManagementScreen: React.FC = () => {
  const setScreen = useGameStore((s) => s.setScreen);
  const returnScreen = useGameStore((s) => s.returnScreen);
  const managingSide = useGameStore((s) => s.managingSide);
  const setManagingSide = useGameStore((s) => s.setManagingSide);
  const homeTeamId = useGameStore((s) => s.homeTeamId);
  const awayTeamId = useGameStore((s) => s.awayTeamId);
  const homeFormation = useGameStore((s) => s.homeFormation);
  const awayFormation = useGameStore((s) => s.awayFormation);
  const setFormation = useGameStore((s) => s.setFormation);
  const squads = useGameStore((s) => s.squads);
  const swapPlayers = useGameStore((s) => s.swapPlayers);
  const options = useGameStore((s) => s.options);
  const updateOptions = useGameStore((s) => s.updateOptions);

  const [tab, setTab] = useState<StrategyTab>('escalacao');
  const [sidebarIdx, setSidebarIdx] = useState(0);
  const [selectedSlotIdx, setSelectedSlotIdx] = useState<number | null>(null);

  const isFromPause = returnScreen === 'PAUSE';
  const homeTeam = getTeamById(homeTeamId);
  const awayTeam = getTeamById(awayTeamId);

  const teamId = managingSide === 'home' ? homeTeamId : awayTeamId;
  const team = getTeamById(teamId);
  const formationId = managingSide === 'home' ? homeFormation : awayFormation;
  const formation = FORMATIONS[formationId];
  const squad = squads[teamId] ?? team.players;

  const sidebarActions = [
    {
      id: 'start',
      label: isFromPause ? 'VOLTAR AO JOGO' : 'INICIAR PARTIDA',
      Icon: Play,
      highlight: true,
      action: () => {
        audioManager.playMenuConfirm();
        setScreen(isFromPause ? 'MATCH' : 'LOADING');
      },
    },
    {
      id: 'escalacao',
      label: 'ESCALAÇÃO',
      Icon: Users,
      action: () => {
        audioManager.playMenuClick();
        setTab('escalacao');
      },
    },
    {
      id: 'formacao',
      label: 'FORMAÇÃO',
      Icon: LayoutGrid,
      action: () => {
        audioManager.playMenuClick();
        setTab('formacao');
      },
    },
    {
      id: 'uniformes',
      label: 'UNIFORMES',
      Icon: Shirt,
      action: () => {
        audioManager.playMenuConfirm();
        setScreen('KIT_SELECT');
      },
    },
    {
      id: 'estadio',
      label: 'ESTÁDIO / CLIMA',
      Icon: CloudSun,
      action: () => {
        audioManager.playMenuClick();
        setTab('estadio');
      },
    },
  ];

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'ArrowUp') {
        e.preventDefault();
        audioManager.playMenuClick();
        setSidebarIdx((p) => (p - 1 + sidebarActions.length) % sidebarActions.length);
      } else if (e.code === 'ArrowDown') {
        e.preventDefault();
        audioManager.playMenuClick();
        setSidebarIdx((p) => (p + 1) % sidebarActions.length);
      } else if (e.code === 'Enter') {
        e.preventDefault();
        sidebarActions[sidebarIdx].action();
      } else if (e.code === 'Escape') {
        e.preventDefault();
        audioManager.playMenuClick();
        if (isFromPause) setScreen('PAUSE');
        else if (returnScreen === 'MAIN_MENU') setScreen('MAIN_MENU');
        else setScreen('TEAM_SELECT');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [sidebarIdx, isFromPause, returnScreen]);

  const handlePlayerClick = (idx: number) => {
    audioManager.playMenuClick();
    if (selectedSlotIdx === null) {
      setSelectedSlotIdx(idx);
    } else if (selectedSlotIdx === idx) {
      setSelectedSlotIdx(null);
    } else {
      swapPlayers(teamId, selectedSlotIdx, idx);
      setSelectedSlotIdx(null);
    }
  };

  return (
    <div className="ps2-backdrop" style={{ zIndex: 35 }}>
      {/* Header Stylized Scoreboard */}
      <div className="ps2-top-bar">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <TeamCrest team={homeTeam} size={32} />
          <span className="font-display" style={{ fontSize: 16, color: '#facc15' }}>{homeTeam.shortName}</span>
          <span style={{ color: '#94a3b8', fontSize: 12 }}>x</span>
          <span className="font-display" style={{ fontSize: 16, color: '#38bdf8' }}>{awayTeam.shortName}</span>
          <TeamCrest team={awayTeam} size={32} />
        </div>

        <h2 className="font-display" style={{ fontSize: 19, color: '#fff' }}>
          PRÉ-PARTIDA / ESTRATÉGIA
        </h2>

        <span className="font-display" style={{ fontSize: 12, color: '#22c55e' }}>
          TEMPO: {options.matchDurationMinutes} MIN
        </span>
      </div>

      {/* Body: Left Sidebar + Right Content Area */}
      <div
        style={{
          flex: 1,
          display: 'grid',
          gridTemplateColumns: '235px 1fr',
          gap: 18,
          padding: '14px 28px',
          minHeight: 0,
        }}
      >
        {/* Left Sidebar */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {sidebarActions.map((item, idx) => {
            const Icon = item.Icon;
            const isFocused = sidebarIdx === idx;
            return (
              <button
                key={item.id}
                className={`ps2-menu-btn ${isFocused ? 'ps2-menu-btn-active' : ''}`}
                style={{
                  padding: '10px 14px',
                  background:
                    item.highlight && !isFocused
                      ? 'linear-gradient(90deg, rgba(22,163,74,0.85), rgba(21,128,61,0.7))'
                      : undefined,
                  borderLeftColor: item.highlight ? '#facc15' : undefined,
                }}
                onMouseEnter={() => setSidebarIdx(idx)}
                onClick={item.action}
              >
                <span className="font-display ps2-arrow-blink" style={{ width: 12, opacity: isFocused ? 1 : 0 }}>
                  &gt;
                </span>
                <Icon size={17} />
                <span className="font-display" style={{ fontSize: 14 }}>
                  {item.label}
                </span>
              </button>
            );
          })}

          {/* Team Switcher inside Strategy */}
          <div className="ps2-panel" style={{ marginTop: 'auto', padding: 10 }}>
            <div style={{ fontSize: 10, color: '#94a3b8', fontWeight: 800, marginBottom: 6 }}>
              EDITANDO EQUIPE:
            </div>
            <div style={{ display: 'flex', gap: 6 }}>
              <button
                className={`bp-btn ${managingSide === 'home' ? 'bp-btn-primary' : ''}`}
                style={{ flex: 1, padding: '6px 4px', fontSize: 11 }}
                onClick={() => {
                  setSelectedSlotIdx(null);
                  setManagingSide('home');
                }}
              >
                <span>{homeTeam.shortName}</span>
              </button>
              <button
                className={`bp-btn ${managingSide === 'away' ? 'bp-btn-primary' : ''}`}
                style={{ flex: 1, padding: '6px 4px', fontSize: 11 }}
                onClick={() => {
                  setSelectedSlotIdx(null);
                  setManagingSide('away');
                }}
              >
                <span>{awayTeam.shortName}</span>
              </button>
            </div>
          </div>
        </div>

        {/* Center/Right Area */}
        <div className="ps2-panel" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 12, minHeight: 0 }}>
          {tab === 'escalacao' && (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, flex: 1, minHeight: 0 }}>
              {/* Left Column: 11 Titulares */}
              <div style={{ display: 'flex', flexDirection: 'column', minHeight: 0 }}>
                <div className="font-display" style={{ fontSize: 14, color: '#22c55e', marginBottom: 6 }}>
                  11 TITULARES — {team.name}
                </div>
                <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 4 }}>
                  {squad.slice(0, 11).map((p, idx) => {
                    const slot = formation.slots[idx];
                    const isSel = selectedSlotIdx === idx;
                    return (
                      <button
                        key={p.id}
                        onClick={() => handlePlayerClick(idx)}
                        style={{
                          display: 'grid',
                          gridTemplateColumns: '38px 30px 1fr 56px',
                          alignItems: 'center',
                          gap: 6,
                          padding: '5px 8px',
                          background: isSel ? 'rgba(250,204,21,0.28)' : 'rgba(2,10,28,0.8)',
                          border: isSel ? '1.5px solid #facc15' : '1px solid rgba(56,189,248,0.25)',
                          color: '#fff',
                          cursor: 'pointer',
                          textAlign: 'left',
                          fontSize: 12,
                        }}
                      >
                        <span
                          className="font-display"
                          style={{
                            fontSize: 10,
                            background: POS_COLORS[p.position],
                            color: '#020617',
                            padding: '1px 4px',
                            textAlign: 'center',
                            textShadow: 'none',
                          }}
                        >
                          {slot?.role ?? p.position}
                        </span>
                        <span style={{ color: '#94a3b8', fontSize: 11 }}>#{p.number}</span>
                        <span style={{ fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {p.name}
                        </span>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                          <div style={{ flex: 1, height: 6, background: '#0f172a' }}>
                            <div style={{ width: `${p.ovr}%`, height: '100%', background: '#22c55e' }} />
                          </div>
                          <span className="font-display" style={{ fontSize: 12, color: '#facc15' }}>{p.ovr}</span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Right Column: Reservas */}
              <div style={{ display: 'flex', flexDirection: 'column', minHeight: 0 }}>
                <div className="font-display" style={{ fontSize: 14, color: '#38bdf8', marginBottom: 6 }}>
                  RESERVAS (CLIQUE 2 PARA TROCAR)
                </div>
                <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 4 }}>
                  {squad.slice(11).map((p, rIdx) => {
                    const idx = 11 + rIdx;
                    const isSel = selectedSlotIdx === idx;
                    return (
                      <button
                        key={p.id}
                        onClick={() => handlePlayerClick(idx)}
                        style={{
                          display: 'grid',
                          gridTemplateColumns: '38px 30px 1fr 20px 56px',
                          alignItems: 'center',
                          gap: 6,
                          padding: '5px 8px',
                          background: isSel ? 'rgba(250,204,21,0.28)' : 'rgba(2,10,28,0.65)',
                          border: isSel ? '1.5px solid #facc15' : '1px solid rgba(56,189,248,0.2)',
                          color: '#cbd5e1',
                          cursor: 'pointer',
                          textAlign: 'left',
                          fontSize: 12,
                        }}
                      >
                        <span
                          className="font-display"
                          style={{
                            fontSize: 10,
                            background: POS_COLORS[p.position],
                            color: '#020617',
                            padding: '1px 4px',
                            textAlign: 'center',
                            textShadow: 'none',
                          }}
                        >
                          {p.position}
                        </span>
                        <span style={{ color: '#64748b', fontSize: 11 }}>#{p.number}</span>
                        <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {p.name}
                        </span>
                        <ArrowRightLeft size={12} color="#64748b" />
                        <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                          <div style={{ flex: 1, height: 6, background: '#0f172a' }}>
                            <div style={{ width: `${p.ovr}%`, height: '100%', background: '#38bdf8' }} />
                          </div>
                          <span className="font-display" style={{ fontSize: 12 }}>{p.ovr}</span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {tab === 'formacao' && (
            <div style={{ display: 'grid', gridTemplateColumns: '220px 1fr', gap: 18, flex: 1, minHeight: 0 }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <div className="font-display" style={{ fontSize: 14, color: '#facc15' }}>
                  ESQUEMA — {team.shortName}
                </div>
                {FORMATION_LIST.map((f) => (
                  <button
                    key={f.id}
                    className={`bp-btn ${formationId === f.id ? 'bp-btn-primary' : ''}`}
                    style={{ width: '100%', justifyContent: 'space-between', fontSize: 14 }}
                    onClick={() => {
                      audioManager.playMenuClick();
                      setFormation(managingSide, f.id);
                    }}
                  >
                    <span>{f.id}</span>
                  </button>
                ))}
                <p style={{ fontSize: 12, color: '#cbd5e1', marginTop: 6, lineHeight: 1.4 }}>
                  {formation.description}
                </p>
              </div>

              {/* 2D Green Tactical Pitch */}
              <div
                style={{
                  background:
                    'repeating-linear-gradient(180deg, #15803d 0px, #15803d 28px, #166534 28px, #166534 56px)',
                  border: '2px solid rgba(255,255,255,0.85)',
                  position: 'relative',
                  overflow: 'hidden',
                }}
              >
                <div style={{ position: 'absolute', top: '50%', left: 0, right: 0, height: 1.5, background: 'rgba(255,255,255,0.55)' }} />
                <div
                  style={{
                    position: 'absolute',
                    top: '50%',
                    left: '50%',
                    width: 64,
                    height: 64,
                    transform: 'translate(-50%, -50%)',
                    borderRadius: '50%',
                    border: '1.5px solid rgba(255,255,255,0.55)',
                  }}
                />
                {formation.slots.map((slot, i) => {
                  const p = squad[i];
                  const leftPct = 50 + slot.x * 40;
                  const topPct = 50 - slot.z * 42;
                  return (
                    <div
                      key={i}
                      style={{
                        position: 'absolute',
                        left: `${leftPct}%`,
                        top: `${topPct}%`,
                        transform: 'translate(-50%, -50%)',
                        textAlign: 'center',
                      }}
                    >
                      <div
                        className="font-display"
                        style={{
                          width: 30,
                          height: 30,
                          borderRadius: '50%',
                          background: team.kits[0].shirt,
                          color: '#fff',
                          border: '2px solid #facc15',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontSize: 12,
                          margin: '0 auto',
                        }}
                      >
                        {p?.number ?? i + 1}
                      </div>
                      <div style={{ fontSize: 10, fontWeight: 800, color: '#fff', background: 'rgba(0,0,0,0.7)', padding: '0 4px' }}>
                        {slot.role}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {tab === 'estadio' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14, padding: 12 }}>
              <div className="font-display" style={{ fontSize: 18, color: '#facc15' }}>
                ESTÁDIO DA PARTIDA: {homeTeam.stadium} ({homeTeam.city})
              </div>
              <div style={{ fontSize: 12, color: '#38bdf8', fontWeight: 700 }}>
                SELECIONE O CÉU / HORÁRIO DO JOGO:
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10 }}>
                {SKY_OPTIONS.map((sky) => (
                  <button
                    key={sky.id}
                    className={`bp-btn ${options.skyId === sky.id ? 'bp-btn-primary' : ''}`}
                    style={{ fontSize: 12, padding: '10px 12px' }}
                    onClick={() => {
                      audioManager.playMenuClick();
                      updateOptions({ skyId: sky.id });
                    }}
                  >
                    <span>{sky.label}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Touch-Friendly Console Footer */}
      <div className="ps2-footer-bar" style={{ height: 46, padding: '0 18px' }}>
        <button
          className="bp-btn"
          style={{ padding: '5px 14px', fontSize: 11 }}
          onClick={() => {
            audioManager.playMenuClick();
            if (isFromPause) setScreen('PAUSE');
            else if (returnScreen === 'MAIN_MENU') setScreen('MAIN_MENU');
            else setScreen('TEAM_SELECT');
          }}
        >
          <span>VOLTAR</span>
        </button>

        <div style={{ display: 'flex', gap: 10 }}>
          {!isFromPause && (
            <button
              className="bp-btn"
              style={{ padding: '5px 14px', fontSize: 11 }}
              onClick={() => {
                audioManager.playMenuClick();
                setScreen('KIT_SELECT');
              }}
            >
              <span>UNIFORMES</span>
            </button>
          )}
          <button
            className="bp-btn bp-btn-green"
            style={{ padding: '5px 18px', fontSize: 12 }}
            onClick={() => {
              audioManager.playMenuConfirm();
              setScreen(isFromPause ? 'MATCH' : 'LOADING');
            }}
          >
            <span>{isFromPause ? 'VOLTAR AO JOGO' : 'INICIAR PARTIDA'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
