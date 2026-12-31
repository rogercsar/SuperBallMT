import React, { useEffect, useState } from 'react';
import { Play, Users, LayoutGrid, Shirt, Sliders, ArrowLeft } from 'lucide-react';
import { FORMATION_LIST, FORMATIONS } from '../data/formations';
import { SKY_OPTIONS } from '../data/skys';
import { BALL_OPTIONS } from '../data/balls';
import { STADIUM_THEMES } from '../data/stadiums';
import { PlayerPosition, getTeamById } from '../data/teams';
import { TeamCrest } from '../components/TeamCrest';
import { p2pManager, useP2PStore } from '../services/p2pManager';
import { audioManager } from '../components/AudioManager';
import { getReadableTextColor } from '../game/sim/math';
import { MatchFormat, TurfType, useGameStore } from '../store/gameStore';
import { useMatchStore } from '../store/matchStore';

type StrategyTab = 'escalacao' | 'formacao' | 'config';

const POS_COLORS: Record<PlayerPosition, string> = {
  GOL: '#e8b84b',
  DEF: '#258a55',
  MEI: '#4bb878',
  ATA: '#e36a71',
};

export const TeamManagementScreen: React.FC = () => {
  const setScreen = useGameStore((s) => s.setScreen);
  const returnScreen = useGameStore((s) => s.returnScreen);
  const matchMode = useGameStore((s) => s.matchMode);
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

  const homeKitIndex = useGameStore((s) => s.homeKitIndex);
  const awayKitIndex = useGameStore((s) => s.awayKitIndex);
  const activePlayScreen = useGameStore((s) => s.activePlayScreen);
  const homeSubsUsed = useMatchStore((s) => s.homeSubsUsed);
  const awaySubsUsed = useMatchStore((s) => s.awaySubsUsed);
  const isHalfTime = useMatchStore((s) => s.isHalfTime);
  const setHalfTime = useMatchStore((s) => s.setHalfTime);
  const recordSubstitution = useMatchStore((s) => s.recordSubstitution);

  const [tab, setTab] = useState<StrategyTab>('escalacao');
  const [selectedSlotIdx, setSelectedSlotIdx] = useState<number | null>(null);
  const [subNotice, setSubNotice] = useState<string | null>(null);

  const p2pStatus = useP2PStore((s) => s.connectionStatus);
  const p2pRole = useP2PStore((s) => s.role);
  const localReady = useP2PStore((s) => s.localReady);
  const remoteReady = useP2PStore((s) => s.remoteReady);
  const isP2P = p2pStatus === 'connected';

  const isFromPause = returnScreen === 'PAUSE' || (returnScreen === 'MATCH' && isHalfTime);
  const homeTeam = getTeamById(homeTeamId);
  const awayTeam = getTeamById(awayTeamId);

  const effectiveSide = isP2P
    ? p2pRole === 'guest'
      ? 'away'
      : 'home'
    : matchMode === '1P_CPU'
      ? 'home'
      : managingSide;
  const teamId = effectiveSide === 'home' ? homeTeamId : awayTeamId;
  const team = getTeamById(teamId);
  const activeKit = team.kits[effectiveSide === 'home' ? homeKitIndex : awayKitIndex] ?? team.kits[0];
  const subsUsed = effectiveSide === 'home' ? homeSubsUsed : awaySubsUsed;
  const maxSubs = options.maxSubstitutions;
  const formationId = effectiveSide === 'home' ? homeFormation : awayFormation;
  const formation = FORMATIONS[formationId];
  const squad = squads[teamId] ?? team.players;

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        e.preventDefault();
        audioManager.playMenuClick();
        if (isFromPause) setScreen(returnScreen === 'PAUSE' ? 'PAUSE' : 'MATCH');
        else if (returnScreen === 'MAIN_MENU') setScreen('MAIN_MENU');
        else setScreen('TEAM_SELECT');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isFromPause, returnScreen]);

  const handlePlayerClick = (idx: number) => {
    audioManager.playMenuClick();
    setSubNotice(null);
    if (selectedSlotIdx === null) {
      setSelectedSlotIdx(idx);
    } else if (selectedSlotIdx === idx) {
      setSelectedSlotIdx(null);
    } else {
      const crossesBench = (selectedSlotIdx < 11) !== (idx < 11);
      if (isFromPause && crossesBench && maxSubs < 99 && subsUsed >= maxSubs) {
        setSubNotice(`Limite de ${maxSubs} substituições atingido nesta partida.`);
        setSelectedSlotIdx(null);
        return;
      }
      if ((selectedSlotIdx === 0 || idx === 0) && crossesBench) {
        setSubNotice('Atenção: você substituiu o goleiro titular.');
      }
      swapPlayers(teamId, selectedSlotIdx, idx);
      if (isFromPause && crossesBench) {
        recordSubstitution(effectiveSide);
      }
      if (isP2P) {
        const updatedSquad = useGameStore.getState().squads[teamId];
        if (updatedSquad) {
          p2pManager.sendPrepUpdate(effectiveSide, { squad: updatedSquad });
        }
      }
      setSelectedSlotIdx(null);
    }
  };

  return (
    <div className="ui-backdrop" style={{ zIndex: 35, padding: '18px 28px' }}>
      {/* Clean Top Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <TeamCrest team={homeTeam} size={28} />
          <span className="font-display" style={{ fontSize: 18 }}>{homeTeam.shortName}</span>
          <span style={{ color: '#839687', fontSize: 12 }}>vs</span>
          <span className="font-display" style={{ fontSize: 18 }}>{awayTeam.shortName}</span>
          <TeamCrest team={awayTeam} size={28} />
        </div>

        {/* Clean Pill Tabs */}
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          <button
            className={`ui-pill ${tab === 'escalacao' ? 'ui-pill-primary' : ''}`}
            style={{ padding: '6px 14px', fontSize: 12 }}
            onClick={() => {
              audioManager.playMenuClick();
              setTab('escalacao');
            }}
          >
            <Users size={13} />
            <span>Escalação</span>
          </button>
          <button
            className={`ui-pill ${tab === 'formacao' ? 'ui-pill-primary' : ''}`}
            style={{ padding: '6px 14px', fontSize: 12 }}
            onClick={() => {
              audioManager.playMenuClick();
              setTab('formacao');
            }}
          >
            <LayoutGrid size={13} />
            <span>Formação</span>
          </button>
          {!isFromPause && (
            <button
              className={`ui-pill ${tab === 'config' ? 'ui-pill-primary' : ''}`}
              style={{ padding: '6px 14px', fontSize: 12 }}
              onClick={() => {
                audioManager.playMenuClick();
                setTab('config');
              }}
            >
              <Sliders size={13} />
              <span>Partida</span>
            </button>
          )}
        </div>

        {matchMode === '1P_2P' && !isP2P ? (
          <div style={{ display: 'flex', gap: 4 }}>
            <button
              className={`ui-pill ${managingSide === 'home' ? 'ui-pill-primary' : ''}`}
              style={{ padding: '4px 10px', fontSize: 11 }}
              onClick={() => {
                setSelectedSlotIdx(null);
                setManagingSide('home');
              }}
            >
              {homeTeam.shortName}
            </button>
            <button
              className={`ui-pill ${managingSide === 'away' ? 'ui-pill-primary' : ''}`}
              style={{ padding: '4px 10px', fontSize: 11 }}
              onClick={() => {
                setSelectedSlotIdx(null);
                setManagingSide('away');
              }}
            >
              {awayTeam.shortName}
            </button>
          </div>
        ) : (
          <span style={{ fontSize: 12, color: '#aeb9ad' }}>{team.name}</span>
        )}
      </div>

      {/* Main Content Area (Clean borderless table / minimalist pitch) */}
      <div className="ui-surface" style={{ flex: 1, margin: '12px 0', padding: '14px 18px', minHeight: 0, display: 'flex', flexDirection: 'column' }}>
        {tab === 'escalacao' && (
          <>
          {(isFromPause || subNotice) && (
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6, fontSize: 11 }}>
              {isFromPause ? (
                <span style={{ color: '#aeb9ad' }}>
                  Substituições usadas:{' '}
                  <b style={{ color: '#e8b84b' }}>
                    {subsUsed}/{maxSubs >= 99 ? '∞' : maxSubs}
                  </b>
                </span>
              ) : (
                <span />
              )}
              {subNotice && <span style={{ color: '#fbbf24' }}>{subNotice}</span>}
            </div>
          )}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 22, flex: 1, minHeight: 0 }}>
            {/* Titulares */}
            <div style={{ display: 'flex', flexDirection: 'column', minHeight: 0 }}>
              <div style={{ fontSize: 11, color: '#4bb878', fontWeight: 700, marginBottom: 6 }}>
                TITULARES (11)
              </div>
              <div style={{ flex: 1, overflowY: 'auto' }}>
                {squad.slice(0, 11).map((p, idx) => {
                  const slot = formation.slots[idx];
                  const isSel = selectedSlotIdx === idx;
                  return (
                    <button
                      key={p.id}
                      onClick={() => handlePlayerClick(idx)}
                      style={{
                        width: '100%',
                        display: 'grid',
                        gridTemplateColumns: '34px 28px 1fr 34px',
                        alignItems: 'center',
                        gap: 8,
                        padding: '6px 8px',
                        background: isSel ? 'rgba(232,184,75,0.16)' : 'transparent',
                        border: 'none',
                        borderBottom: '1px solid rgba(255,255,255,0.07)',
                        color: isSel ? '#e8b84b' : '#f4f0e2',
                        cursor: 'pointer',
                        textAlign: 'left',
                        fontSize: 12,
                      }}
                    >
                      <span style={{ fontSize: 10, fontWeight: 800, color: POS_COLORS[p.position] }}>
                        {slot?.role ?? p.position}
                      </span>
                      <span className="tabular" style={{ color: '#aeb9ad', fontSize: 11 }}>{p.number}</span>
                      <span style={{ fontWeight: 500, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {p.name}
                      </span>
                      <span className="tabular font-display" style={{ fontSize: 14, color: '#4bb878', textAlign: 'right' }}>
                        {p.ovr}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Reservas */}
            <div style={{ display: 'flex', flexDirection: 'column', minHeight: 0 }}>
              <div style={{ fontSize: 11, color: '#258a55', fontWeight: 700, marginBottom: 6 }}>
                RESERVAS (CLIQUE 2 PARA TROCAR)
              </div>
              <div style={{ flex: 1, overflowY: 'auto' }}>
                {squad.slice(11).map((p, rIdx) => {
                  const idx = 11 + rIdx;
                  const isSel = selectedSlotIdx === idx;
                  return (
                    <button
                      key={p.id}
                      onClick={() => handlePlayerClick(idx)}
                      style={{
                        width: '100%',
                        display: 'grid',
                        gridTemplateColumns: '34px 28px 1fr 34px',
                        alignItems: 'center',
                        gap: 8,
                        padding: '6px 8px',
                        background: isSel ? 'rgba(232,184,75,0.16)' : 'transparent',
                        border: 'none',
                        borderBottom: '1px solid rgba(255,255,255,0.07)',
                        color: isSel ? '#e8b84b' : '#d6d3c4',
                        cursor: 'pointer',
                        textAlign: 'left',
                        fontSize: 12,
                      }}
                    >
                      <span style={{ fontSize: 10, fontWeight: 800, color: POS_COLORS[p.position] }}>
                        {p.position}
                      </span>
                      <span className="tabular" style={{ color: '#839687', fontSize: 11 }}>{p.number}</span>
                      <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {p.name}
                      </span>
                      <span className="tabular font-display" style={{ fontSize: 14, textAlign: 'right' }}>
                        {p.ovr}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
          </>
        )}

        {tab === 'formacao' && (
          <div style={{ display: 'grid', gridTemplateColumns: '160px 1fr', gap: 18, flex: 1, minHeight: 0 }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {FORMATION_LIST.map((f) => (
                <button
                  key={f.id}
                  className={`ui-pill ${formationId === f.id ? 'ui-pill-primary' : ''}`}
                  style={{ width: '100%' }}
                  onClick={() => {
                    audioManager.playMenuClick();
                    setFormation(effectiveSide, f.id);
                    if (isP2P) p2pManager.sendPrepUpdate(effectiveSide, { formation: f.id });
                  }}
                >
                  {f.id}
                </button>
              ))}
            </div>

            {/* Minimalist Tactical Pitch */}
            <div
              style={{
                borderRadius: 12,
                background: 'rgba(20, 83, 45, 0.55)',
                border: '1px solid rgba(255,255,255,0.22)',
                position: 'relative',
                overflow: 'hidden',
              }}
            >
              <div style={{ position: 'absolute', top: '50%', left: 0, right: 0, height: 1, background: 'rgba(255,255,255,0.25)' }} />
              <div
                style={{
                  position: 'absolute',
                  top: '50%',
                  left: '50%',
                  width: 56,
                  height: 56,
                  transform: 'translate(-50%, -50%)',
                  borderRadius: '50%',
                  border: '1px solid rgba(255,255,255,0.25)',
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
                      className="tabular"
                      style={{
                        width: 26,
                        height: 26,
                        borderRadius: '50%',
                        background: activeKit.shirt,
                        color: getReadableTextColor(activeKit.shirt),
                        border: '1.5px solid #e8b84b',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: 11,
                        fontWeight: 700,
                        margin: '0 auto',
                      }}
                    >
                      {p?.number ?? i + 1}
                    </div>
                    <div style={{ fontSize: 9, fontWeight: 700, color: '#e6e1d3', marginTop: 1 }}>{slot.role}</div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {tab === 'config' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12, overflowY: 'auto', paddingRight: 4 }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, alignItems: 'center', borderBottom: '1px solid rgba(255,255,255,0.08)', paddingBottom: 10 }}>
              <div>
                <div style={{ fontSize: 10, color: '#aeb9ad', marginBottom: 4 }}>TEMPO</div>
                <div style={{ display: 'flex', gap: 6 }}>
                  {([2, 3, 5, 10] as const).map((m) => (
                    <button
                      key={m}
                      className={`ui-pill ${options.matchDurationMinutes === m ? 'ui-pill-primary' : ''}`}
                      style={{ padding: '4px 10px', fontSize: 11 }}
                      onClick={() => updateOptions({ matchDurationMinutes: m })}
                    >
                      {m}'
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div style={{ fontSize: 10, color: '#aeb9ad', marginBottom: 4 }}>SUBSTITUIÇÕES</div>
                <div style={{ display: 'flex', gap: 6 }}>
                  {([3, 5, 99] as const).map((v) => (
                    <button
                      key={v}
                      className={`ui-pill ${options.maxSubstitutions === v ? 'ui-pill-primary' : ''}`}
                      style={{ padding: '4px 10px', fontSize: 11 }}
                      onClick={() => updateOptions({ maxSubstitutions: v })}
                    >
                      {v === 99 ? 'Ilim.' : v}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div style={{ fontSize: 10, color: '#aeb9ad', marginBottom: 4 }}>TEMPOS</div>
                <div style={{ display: 'flex', gap: 6 }}>
                  <button
                    className={`ui-pill ${options.matchHalves === 2 ? 'ui-pill-primary' : ''}`}
                    style={{ padding: '4px 10px', fontSize: 11 }}
                    onClick={() => updateOptions({ matchHalves: 2 })}
                  >
                    1º e 2º Tempo
                  </button>
                  <button
                    className={`ui-pill ${options.matchHalves === 1 ? 'ui-pill-primary' : ''}`}
                    style={{ padding: '4px 10px', fontSize: 11 }}
                    onClick={() => updateOptions({ matchHalves: 1 })}
                  >
                    Tempo Único
                  </button>
                </div>
              </div>

              <div>
                <div style={{ fontSize: 10, color: '#aeb9ad', marginBottom: 4 }}>SE EMPATAR</div>
                <div style={{ display: 'flex', gap: 6 }}>
                  <button
                    className={`ui-pill ${options.extraTimeEnabled ? 'ui-pill-green' : ''}`}
                    style={{ padding: '4px 10px', fontSize: 11 }}
                    onClick={() => updateOptions({ extraTimeEnabled: !options.extraTimeEnabled })}
                  >
                    Prorrogação: {options.extraTimeEnabled ? 'Sim' : 'Não'}
                  </button>
                  <button
                    className={`ui-pill ${options.penaltiesEnabled ? 'ui-pill-green' : ''}`}
                    style={{ padding: '4px 10px', fontSize: 11 }}
                    onClick={() => updateOptions({ penaltiesEnabled: !options.penaltiesEnabled })}
                  >
                    Pênaltis: {options.penaltiesEnabled ? 'Sim' : 'Não'}
                  </button>
                </div>
              </div>

              <div>
                <div style={{ fontSize: 10, color: '#aeb9ad', marginBottom: 4 }}>FORMATO</div>
                <div style={{ display: 'flex', gap: 6 }}>
                  {(
                    [
                      { id: 'single', label: 'Ida' },
                      { id: 'two_legs', label: 'Ida e Volta' },
                    ] as { id: MatchFormat; label: string }[]
                  ).map((f) => (
                    <button
                      key={f.id}
                      className={`ui-pill ${options.matchFormat === f.id ? 'ui-pill-primary' : ''}`}
                      style={{ padding: '4px 10px', fontSize: 11 }}
                      onClick={() => updateOptions({ matchFormat: f.id })}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div style={{ borderBottom: '1px solid rgba(255,255,255,0.08)', paddingBottom: 10 }}>
              <div style={{ fontSize: 10, color: '#aeb9ad', marginBottom: 6 }}>GRAMADO</div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {(
                  [
                    { id: 'classic', label: 'Clássico' },
                    { id: 'striped', label: 'Listrado' },
                    { id: 'checkered', label: 'Quadriculado' },
                    { id: 'worn', label: 'Terrão' },
                  ] as { id: TurfType; label: string }[]
                ).map((t) => (
                  <button
                    key={t.id}
                    className={`ui-pill ${options.turfType === t.id ? 'ui-pill-primary' : ''}`}
                    style={{ padding: '4px 12px', fontSize: 11 }}
                    onClick={() => updateOptions({ turfType: t.id })}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

            <div style={{ borderBottom: '1px solid rgba(255,255,255,0.08)', paddingBottom: 10 }}>
              <div style={{ fontSize: 10, color: '#aeb9ad', marginBottom: 6 }}>ESTÁDIO</div>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {Object.keys(STADIUM_THEMES).map((stadiumName) => (
                  <button
                    key={stadiumName}
                    className={`ui-pill ${options.selectedStadium === stadiumName ? 'ui-pill-primary' : ''}`}
                    style={{ padding: '4px 10px', fontSize: 11 }}
                    onClick={() => updateOptions({ selectedStadium: stadiumName })}
                  >
                    {stadiumName}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div style={{ fontSize: 10, color: '#aeb9ad', marginBottom: 6 }}>CÉU / CLIMA</div>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {SKY_OPTIONS.map((sky) => (
                  <button
                    key={sky.id}
                    className={`ui-pill ${options.skyId === sky.id ? 'ui-pill-primary' : ''}`}
                    style={{ padding: '4px 10px', fontSize: 11 }}
                    onClick={() => updateOptions({ skyId: sky.id })}
                  >
                    {sky.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div style={{ fontSize: 10, color: '#aeb9ad', marginBottom: 6 }}>BOLA DA PARTIDA</div>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {BALL_OPTIONS.map((ball) => (
                  <button
                    key={ball.id}
                    className={`ui-pill ${(options.selectedBallId ?? 'default') === ball.id ? 'ui-pill-primary' : ''}`}
                    style={{ padding: '4px 10px', fontSize: 11 }}
                    onClick={() => updateOptions({ selectedBallId: ball.id })}
                  >
                    {ball.name}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Clean Footer Actions */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <button
          className="ui-pill"
          onClick={() => {
            audioManager.playMenuClick();
            if (isFromPause) setScreen(returnScreen === 'PAUSE' ? 'PAUSE' : 'MATCH');
            else if (returnScreen === 'MAIN_MENU') setScreen('MAIN_MENU');
            else setScreen('TEAM_SELECT');
          }}
        >
          <ArrowLeft size={14} />
          <span>Voltar</span>
        </button>

        <div style={{ display: 'flex', gap: 10 }}>
          {!isFromPause && (
            <button
              className="ui-pill"
              onClick={() => {
                audioManager.playMenuClick();
                setScreen('KIT_SELECT');
              }}
            >
              <Shirt size={14} />
              <span>Uniformes</span>
            </button>
          )}
          <button
            className="ui-pill ui-pill-green"
            onClick={() => {
              audioManager.playMenuConfirm();
              if (isP2P && !isFromPause) {
                p2pManager.setLocalReady(!localReady);
              } else {
                if (isHalfTime) setHalfTime(false);
                setScreen(isFromPause ? activePlayScreen : 'LOADING');
              }
            }}
          >
            <Play size={14} />
            <span>
              {isFromPause
                ? 'Voltar ao Jogo'
                : isP2P
                  ? localReady
                    ? remoteReady
                      ? 'Iniciando...'
                      : 'Aguardando adversário...'
                    : 'Pronto para Jogar'
                  : 'Iniciar Partida'}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};
