import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  MapPin,
  Trophy,
  Wifi,
} from 'lucide-react';
import { SKY_OPTIONS, getSkyById } from '../data/skys';
import {
  INTERIOR_MUNICIPALITIES,
  MT_TEAMS,
  REGION_POLO_SUMMARY,
  TEAM_REGIONS,
  TeamData,
  TeamRegion,
  getTeamById,
  getTeamsByRegion,
} from '../data/teams';
import { TeamCrest } from '../components/TeamCrest';
import { P2PLobbyModal } from '../components/P2PLobbyModal';
import { p2pManager, useP2PStore } from '../services/p2pManager';
import { audioManager } from '../components/AudioManager';
import { useGameStore } from '../store/gameStore';

const REGION_ACCENT: Record<TeamRegion, string> = {
  'Clássicos MT': '#e8b84b',
  Cuiabá: '#bb3845',
  'Várzea Grande': '#258a55',
  Interior: '#4bb878',
  'Índice Técnico': '#c084fc',
};

const REGION_TAGLINE: Record<TeamRegion, string> = {
  'Clássicos MT': 'Os 8 times tradicionais do Superball MT',
  Cuiabá: '24 polos regionais / de bairro • Fase 128',
  'Várzea Grande': '14 polos locais • Fase 128',
  Interior: 'Baixada Cuiabana, Nortão, Oeste, Sul e Araguaia',
  'Índice Técnico': 'Classificados por melhores campanhas gerais',
};

const ThinStat: React.FC<{ label: string; value: number; color: string }> = ({
  label,
  value,
  color,
}) => (
  <div style={{ display: 'flex', alignItems: 'center', gap: 5, width: '100%' }}>
    <span style={{ fontSize: 9, color: '#aeb9ad', width: 22, fontWeight: 700 }}>{label}</span>
    <div
      style={{
        flex: 1,
        height: 3,
        background: 'rgba(255,255,255,0.14)',
        borderRadius: 99,
        overflow: 'hidden',
      }}
    >
      <div
        style={{
          width: `${Math.min(100, (value / 5) * 100)}%`,
          height: '100%',
          background: color,
          borderRadius: 99,
        }}
      />
    </div>
  </div>
);

export const TeamSelectScreen: React.FC = () => {
  const setScreen = useGameStore((s) => s.setScreen);
  const matchMode = useGameStore((s) => s.matchMode);
  const setMatchMode = useGameStore((s) => s.setMatchMode);
  const homeTeamId = useGameStore((s) => s.homeTeamId);
  const awayTeamId = useGameStore((s) => s.awayTeamId);
  const selectHomeTeam = useGameStore((s) => s.selectHomeTeam);
  const selectAwayTeam = useGameStore((s) => s.selectAwayTeam);
  const skyId = useGameStore((s) => s.options.skyId);
  const updateOptions = useGameStore((s) => s.updateOptions);

  const [activeSide, setActiveSide] = useState<'home' | 'away'>('home');
  // null = shows the Regions picker screen; non-null = shows teams inside that region
  const [selectedRegion, setSelectedRegion] = useState<TeamRegion | null>('Clássicos MT');
  const [municipalityFilter, setMunicipalityFilter] = useState<string>('ALL');
  const [showP2PLobby, setShowP2PLobby] = useState(false);

  const p2pStatus = useP2PStore((s) => s.connectionStatus);
  const p2pRole = useP2PStore((s) => s.role);
  const isP2P = p2pStatus === 'connected';
  const currentSky = getSkyById(skyId);

  useEffect(() => {
    if (isP2P) {
      setShowP2PLobby(false);
      setActiveSide(p2pRole === 'guest' ? 'away' : 'home');
    }
  }, [isP2P, p2pRole]);

  const showingTeams = selectedRegion !== null;

  const regionCounts = useMemo(() => {
    const map: Record<TeamRegion, TeamData[]> = {
      'Clássicos MT': [],
      Cuiabá: [],
      'Várzea Grande': [],
      Interior: [],
      'Índice Técnico': [],
    };
    for (const t of MT_TEAMS) {
      const reg = t.region ?? 'Clássicos MT';
      map[reg].push(t);
    }
    return map;
  }, []);

  const municipalityCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const t of regionCounts.Interior) {
      const key = t.municipality ?? t.city;
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    return counts;
  }, [regionCounts.Interior]);

  const filteredTeams = useMemo(() => {
    if (!selectedRegion) return [];
    return getTeamsByRegion(
      selectedRegion,
      selectedRegion === 'Interior' ? municipalityFilter : undefined
    );
  }, [selectedRegion, municipalityFilter]);

  const homeTeam = getTeamById(homeTeamId);
  const awayTeam = getTeamById(awayTeamId);

  const selectTeamDirect = (side: 'home' | 'away', teamId: string) => {
    if (
      isP2P &&
      ((p2pRole === 'host' && side !== 'home') || (p2pRole === 'guest' && side !== 'away'))
    ) {
      return;
    }
    audioManager.playMenuClick();
    if (side === 'home') {
      selectHomeTeam(teamId);
      if (isP2P) p2pManager.sendPrepUpdate('home', { teamId });
    } else {
      selectAwayTeam(teamId);
      if (isP2P) p2pManager.sendPrepUpdate('away', { teamId });
    }
  };

  const cycleTeam = (side: 'home' | 'away', dir: -1 | 1) => {
    const list = filteredTeams.length > 0 ? filteredTeams : MT_TEAMS;
    const curId = side === 'home' ? homeTeamId : awayTeamId;
    const idx = list.findIndex((t) => t.id === curId);
    const next = list[((idx < 0 ? 0 : idx) + dir + list.length) % list.length];
    selectTeamDirect(side, next.id);
  };

  const handleBack = () => {
    audioManager.playMenuClick();
    setScreen('MAIN_MENU');
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'SELECT') return;
      if (e.code === 'ArrowRight' || e.code === 'KeyD') {
        e.preventDefault();
        cycleTeam(activeSide, 1);
      } else if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
        e.preventDefault();
        cycleTeam(activeSide, -1);
      } else if (e.code === 'Enter') {
        e.preventDefault();
        audioManager.playMenuConfirm();
        setScreen('TEAM_MANAGEMENT', 'TEAM_SELECT');
      } else if (e.code === 'Tab') {
        e.preventDefault();
        if (!isP2P) setActiveSide((s) => (s === 'home' ? 'away' : 'home'));
      } else if (e.code === 'Escape') {
        e.preventDefault();
        handleBack();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeSide, homeTeamId, awayTeamId, matchMode, isP2P, p2pRole, filteredTeams]);

  const renderCompactSlot = (team: TeamData, side: 'home' | 'away') => {
    const isHome = side === 'home';
    const isSelected = activeSide === side;
    const isLocked = isP2P && ((p2pRole === 'host' && !isHome) || (p2pRole === 'guest' && isHome));
    const accent = isHome ? '#e8b84b' : '#4bb878';
    const avgOvr = Math.round(team.players.slice(0, 11).reduce((s, p) => s + p.ovr, 0) / 11);

    return (
      <div
        role="button"
        tabIndex={0}
        onClick={() => {
          if (!isLocked) setActiveSide(side);
        }}
        onKeyDown={(e) => {
          if (!isLocked && (e.key === 'Enter' || e.key === ' ')) setActiveSide(side);
        }}
        className={`ui-surface team-select-slot ${isSelected ? 'team-select-slot-active' : ''}`}
        style={{
          padding: '8px 12px',
          display: 'flex',
          alignItems: 'center',
          gap: 10,
          cursor: isLocked ? 'default' : 'pointer',
          borderColor: isSelected ? accent : 'rgba(255,255,255,0.1)',
          background: isSelected ? 'rgba(16, 41, 27, 0.78)' : 'rgba(7, 24, 15, 0.48)',
          opacity: isSelected ? 1 : 0.78,
          minWidth: 0,
        }}
      >
        <button
          type="button"
          aria-label="Time anterior"
          className="ui-pill team-select-arrow"
          disabled={isLocked}
          style={{ padding: 4, flexShrink: 0 }}
          onClick={(e) => {
            e.stopPropagation();
            cycleTeam(side, -1);
          }}
        >
          <ChevronLeft size={14} />
        </button>

        <TeamCrest team={team} size={42} className="team-select-crest" />

        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="team-select-meta" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <span style={{ fontSize: 10, fontWeight: 800, color: accent, letterSpacing: 0.4 }}>
              {isHome ? 'P1 • CASA' : matchMode === '1P_2P' ? 'P2 • FORA' : 'CPU • FORA'}
            </span>
            <span className="font-display tabular" style={{ fontSize: 15, color: '#fff', lineHeight: 1 }}>
              {avgOvr}
            </span>
            {isSelected && (
              <span
                style={{
                  fontSize: 9,
                  fontWeight: 800,
                  color: '#07180f',
                  background: accent,
                  borderRadius: 99,
                  padding: '1px 6px',
                  marginLeft: 'auto',
                }}
              >
                EDITANDO
              </span>
            )}
          </div>
          <div
            className="font-display"
            style={{
              fontSize: 16,
              color: '#fff',
              lineHeight: 1.05,
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
            }}
          >
            {team.name}
          </div>
          <div className="team-select-stats" style={{ display: 'flex', gap: 8, marginTop: 3 }}>
            <ThinStat label="ATQ" value={team.stars.attack} color="#bb3845" />
            <ThinStat label="MEI" value={team.stars.midfield} color="#258a55" />
            <ThinStat label="DEF" value={team.stars.defense} color="#258a55" />
          </div>
        </div>

        <button
          type="button"
          aria-label="Próximo time"
          className="ui-pill team-select-arrow"
          disabled={isLocked}
          style={{ padding: 4, flexShrink: 0 }}
          onClick={(e) => {
            e.stopPropagation();
            cycleTeam(side, 1);
          }}
        >
          <ChevronRight size={14} />
        </button>
      </div>
    );
  };

  const renderLandscapeTeamGrid = (side: 'home' | 'away') => {
    const isHome = side === 'home';
    const isLocked = isP2P && ((p2pRole === 'host' && !isHome) || (p2pRole === 'guest' && isHome));
    const selectedTeamId = isHome ? homeTeamId : awayTeamId;

    return (
      <div className={`team-select-landscape-grid ${isHome ? 'team-select-landscape-home' : 'team-select-landscape-away'}`}>
        {filteredTeams.map((team) => {
          const isSelected = team.id === selectedTeamId;
          return (
            <button
              key={team.id}
              type="button"
              className={`team-select-landscape-team ${isSelected ? 'team-select-landscape-selected' : ''}`}
              aria-label={team.name}
              title={team.name}
              disabled={isLocked}
              onClick={() => {
                setActiveSide(side);
                selectTeamDirect(side, team.id);
              }}
            >
              <TeamCrest team={team} size={48} />
            </button>
          );
        })}
      </div>
    );
  };

  return (
    <div className="ui-backdrop" style={{ zIndex: 25, padding: '14px 20px', gap: 10 }}>
      {/* Top Bar */}
      <div
        className="team-select-topbar"
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 8,
        }}
      >
        <div className="team-select-mode-row" style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          <button
            className={`ui-pill ${matchMode === '1P_CPU' ? 'ui-pill-primary' : ''}`}
            style={{ padding: '5px 12px', fontSize: 11 }}
            onClick={() => {
              audioManager.playMenuClick();
              setMatchMode('1P_CPU');
            }}
          >
            1P vs CPU
          </button>
          <button
            className={`ui-pill ${matchMode === '1P_2P' ? 'ui-pill-primary' : ''}`}
            style={{ padding: '5px 12px', fontSize: 11 }}
            onClick={() => {
              audioManager.playMenuClick();
              setMatchMode('1P_2P');
            }}
          >
            1P vs 2P
          </button>
          <button
            className="ui-pill ui-pill-green"
            style={{ padding: '5px 12px', fontSize: 11 }}
            onClick={() => {
              audioManager.playMenuClick();
              setMatchMode('1P_2P');
              setShowP2PLobby(true);
            }}
          >
            <Wifi size={12} />
            <span>Online P2P</span>
          </button>
        </div>

        <h2 className="font-display team-select-title" style={{ fontSize: 20, color: '#fff', letterSpacing: 1 }}>
          SELECIONAR TIME
        </h2>

        <button
          className="ui-pill team-select-sky"
          style={{ padding: '5px 12px', fontSize: 11 }}
          onClick={() => {
            audioManager.playMenuClick();
            const idx = SKY_OPTIONS.findIndex((s) => s.id === skyId);
            const next = SKY_OPTIONS[(idx + 1) % SKY_OPTIONS.length];
            updateOptions({ skyId: next.id });
          }}
        >
          {currentSky.label}
        </button>
      </div>

      {/* Compact Live VS Bar */}
      <div
        className="responsive-vs-grid"
        style={{
          display: 'grid',
          gridTemplateColumns: 'minmax(0, 1fr) auto minmax(0, 1fr)',
          gap: 10,
          alignItems: 'center',
          width: '100%',
          maxWidth: 980,
          margin: '0 auto',
        }}
      >
        {renderCompactSlot(homeTeam, 'home')}
        <div className="font-display" style={{ fontSize: 24, color: '#e8b84b', padding: '0 2px' }}>
          VS
        </div>
        {renderCompactSlot(awayTeam, 'away')}
      </div>

      {/* Main 2-Stage Panel: Regions Picker -> Teams Inside Selected Region */}
      <div
        className="ui-surface team-select-panel"
        style={{
          flex: 1,
          minHeight: 0,
          width: '100%',
          maxWidth: 980,
          margin: '0 auto',
          padding: '12px 14px',
          display: 'flex',
          flexDirection: 'column',
          gap: 10,
        }}
      >
        {/* Region and active side */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 10,
            flexWrap: 'wrap',
          }}
        >
          <div className="team-select-toolbar" style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            {showingTeams ? (
              <>
                <button
                  type="button"
                  className="ui-pill"
                  style={{ padding: '4px 10px', fontSize: 11 }}
                  onClick={() => {
                    audioManager.playMenuClick();
                    setSelectedRegion(null);
                    setMunicipalityFilter('ALL');
                  }}
                >
                  <ArrowLeft size={12} />
                  <span>Regiões</span>
                </button>
                <span
                  className="font-display"
                  style={{
                    fontSize: 17,
                    color: selectedRegion ? REGION_ACCENT[selectedRegion] : '#e8b84b',
                    letterSpacing: 0.8,
                  }}
                >
                  {selectedRegion}
                </span>
                <span className="team-select-count" style={{ fontSize: 11, color: '#aeb9ad' }}>
                  • {filteredTeams.length} {filteredTeams.length === 1 ? 'clube' : 'clubes'}
                </span>
                <span className="team-select-side-label" style={{ fontSize: 11, color: activeSide === 'home' ? '#e8b84b' : '#4bb878' }}>
                  (escolhendo para {activeSide === 'home' ? 'P1 • CASA' : matchMode === '1P_2P' ? 'P2 • FORA' : 'CPU • FORA'})
                </span>
              </>
            ) : (
              <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                <MapPin size={15} color="#e8b84b" />
                <span className="font-display" style={{ fontSize: 18, color: '#e8b84b' }}>
                  ESCOLHA UMA REGIÃO
                </span>

              </div>
            )}
          </div>

        </div>

        <div className="team-select-region-tabs" style={{ display: 'flex', gap: 6, overflowX: 'auto', paddingBottom: 2 }}>
          {TEAM_REGIONS.map((region) => (
            <button
              key={region}
              type="button"
              className={`ui-pill ${selectedRegion === region ? 'ui-pill-primary' : ''}`}
              style={{ flexShrink: 0, padding: '5px 11px', borderRadius: 6, fontSize: 10 }}
              onClick={() => {
                audioManager.playMenuClick();
                setSelectedRegion(region);
                setMunicipalityFilter('ALL');
              }}
            >
              {region}
            </button>
          ))}
        </div>

        {showingTeams && (
          <div className="team-select-landscape-layout">
            <section className="team-select-landscape-side" aria-label="Seleção do time da casa">
              <div className="team-select-landscape-side-label">CASA</div>
              {renderLandscapeTeamGrid('home')}
            </section>
            <div className="team-select-landscape-center">
              <TeamCrest team={homeTeam} size={46} />
              <span className="team-select-landscape-name">{homeTeam.shortName}</span>
              <span className="font-display team-select-landscape-vs">VS</span>
              <span className="team-select-landscape-name">{awayTeam.shortName}</span>
              <TeamCrest team={awayTeam} size={46} />
            </div>
            <section className="team-select-landscape-side" aria-label="Seleção do time visitante">
              <div className="team-select-landscape-side-label">FORA</div>
              {renderLandscapeTeamGrid('away')}
            </section>
          </div>
        )}

        {/* STAGE 1: Available Regions Grid */}
        {!showingTeams && (
          <div
            style={{
              flex: 1,
              minHeight: 0,
              overflowY: 'auto',
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
              gap: 12,
              alignContent: 'start',
              paddingRight: 4,
            }}
          >
            {TEAM_REGIONS.map((region) => {
              const teamsInRegion = regionCounts[region];
              const accent = REGION_ACCENT[region];
              const previewTeams = teamsInRegion.slice(0, 4);
              const extraLabel =
                region === 'Interior' ? `${INTERIOR_MUNICIPALITIES.length} municípios` : null;

              return (
                <button
                  key={region}
                  type="button"
                  onClick={() => {
                    audioManager.playMenuConfirm();
                    setSelectedRegion(region);
                    setMunicipalityFilter('ALL');
                  }}
                  style={{
                    background: 'rgba(16, 41, 27, 0.68)',
                    border: `1px solid ${accent}55`,
                    borderRadius: 14,
                    padding: '14px 14px',
                    cursor: 'pointer',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'flex-start',
                    gap: 8,
                    textAlign: 'left',
                    color: '#fff',
                    transition: 'transform 0.14s ease, border-color 0.14s ease',
                  }}
                >
                  <div
                    style={{
                      width: '100%',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      {region === 'Índice Técnico' ? (
                        <Trophy size={15} color={accent} />
                      ) : (
                        <MapPin size={15} color={accent} />
                      )}
                      <span className="font-display" style={{ fontSize: 19, color: accent }}>
                        {region}
                      </span>
                    </div>
                    <span
                      className="tabular"
                      style={{
                        fontSize: 11,
                        fontWeight: 800,
                        color: '#07180f',
                        background: accent,
                        borderRadius: 99,
                        padding: '2px 8px',
                      }}
                    >
                      {teamsInRegion.length}
                    </span>
                  </div>

                  <div style={{ fontSize: 11, color: '#d6d3c4', lineHeight: 1.35 }}>
                    {REGION_TAGLINE[region]}
                    {extraLabel ? ` • ${extraLabel}` : ''}
                  </div>

                  <div
                    style={{
                      width: '100%',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      marginTop: 'auto',
                      paddingTop: 4,
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                      {previewTeams.map((pt) => (
                        <TeamCrest key={pt.id} team={pt} size={24} />
                      ))}
                    </div>
                    <span style={{ fontSize: 11, fontWeight: 700, color: accent }}>
                      Ver times →
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        )}

        {/* STAGE 2: Teams Inside Selected Region (with optional Interior Municipality chips) */}
        {showingTeams && (
          <>
            {selectedRegion && selectedRegion !== 'Clássicos MT' && (
              <div className="team-select-region-summary" style={{ fontSize: 10, color: '#aeb9ad' }}>
                {REGION_POLO_SUMMARY[selectedRegion]}
              </div>
            )}

            {selectedRegion === 'Interior' && (
              <div className="team-select-municipality-filters" style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className={`ui-pill ${municipalityFilter === 'ALL' ? 'ui-pill-primary' : ''}`}
                  style={{ padding: '3px 10px', fontSize: 10 }}
                  onClick={() => setMunicipalityFilter('ALL')}
                >
                  Todos ({regionCounts.Interior.length})
                </button>
                {INTERIOR_MUNICIPALITIES.map((m) => (
                  <button
                    key={m}
                    type="button"
                    className={`ui-pill ${municipalityFilter === m ? 'ui-pill-primary' : ''}`}
                    style={{ padding: '3px 10px', fontSize: 10 }}
                    onClick={() => {
                      audioManager.playMenuClick();
                      setMunicipalityFilter(m);
                    }}
                  >
                    {m} ({municipalityCounts.get(m) ?? 0})
                  </button>
                ))}
              </div>
            )}

            {selectedRegion === 'Interior' && (
              <select
                className="team-select-municipality-select"
                value={municipalityFilter}
                onChange={(event) => setMunicipalityFilter(event.target.value)}
                style={{ display: 'none', padding: '7px 10px', borderRadius: 6, background: '#10291b', color: '#fff', border: '1px solid rgba(255,255,255,0.16)' }}
              >
                <option value="ALL">Todos os municípios</option>
                {INTERIOR_MUNICIPALITIES.map((municipality) => (
                  <option key={municipality} value={municipality}>{municipality}</option>
                ))}
              </select>
            )}

            <div
              className="team-select-team-grid team-select-standard-list"
              style={{
                flex: 1,
                minHeight: 0,
                overflowY: 'auto',
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(175px, 1fr))',
                gap: 8,
                alignContent: 'start',
                paddingRight: 4,
              }}
            >
              {filteredTeams.map((team) => {
                const isHome = team.id === homeTeamId;
                const isAway = team.id === awayTeamId;
                const avgOvr = Math.round(
                  team.players.slice(0, 11).reduce((s, p) => s + p.ovr, 0) / 11
                );

                return (
                  <button
                    key={team.id}
                    className="team-select-team"
                    aria-label={team.name}
                    title={team.name}
                    type="button"
                    onClick={() => selectTeamDirect(activeSide, team.id)}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 9,
                      padding: '8px 10px',
                      borderRadius: 10,
                      textAlign: 'left',
                      cursor: 'pointer',
                      color: '#fff',
                      background: isHome
                        ? 'rgba(232, 184, 75, 0.14)'
                        : isAway
                          ? 'rgba(75, 184, 120, 0.14)'
                          : 'rgba(16, 41, 27, 0.62)',
                      border: `1px solid ${isHome
                        ? 'rgba(232, 184, 75, 0.8)'
                        : isAway
                          ? 'rgba(75, 184, 120, 0.8)'
                          : 'rgba(255, 255, 255, 0.08)'
                        }`,
                    }}
                  >
                    <TeamCrest team={team} size={42} className="team-select-team-crest" />
                    <div className="team-select-team-copy" style={{ flex: 1, minWidth: 0 }}>
                      <div className="font-display team-select-team-city"
                        style={{
                          fontSize: 13,
                          lineHeight: 1.05,
                          color: isHome ? '#e8b84b' : isAway ? '#4bb878' : '#fff',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {team.name}
                      </div>
                      <div
                        style={{
                          fontSize: 9,
                          color: '#aeb9ad',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {team.city}
                        {team.polo ? ` • ${team.polo}` : ''}
                      </div>
                    </div>
                    <div className="team-select-team-rating" style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 2 }}>
                      <span className="font-display tabular" style={{ fontSize: 14, color: '#d6d3c4', lineHeight: 1 }}>
                        {avgOvr}
                      </span>
                      {(isHome || isAway) && (
                        <span
                          style={{
                            fontSize: 8,
                            fontWeight: 800,
                            padding: '1px 5px',
                            borderRadius: 99,
                            background: isHome ? '#e8b84b' : '#4bb878',
                            color: '#07180f',
                          }}
                        >
                          {isHome ? 'CASA' : 'FORA'}
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}

              {filteredTeams.length === 0 && (
                <div style={{ padding: 16, fontSize: 12, color: '#aeb9ad' }}>
                  Nenhum clube nesta região.
                </div>
              )}
            </div>
          </>
        )}
      </div>

      {/* Footer Actions */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          width: '100%',
          maxWidth: 980,
          margin: '0 auto',
        }}
      >
        <button type="button" className="ui-pill" onClick={handleBack}>
          <ArrowLeft size={14} />
          <span>Voltar</span>
        </button>

        <button
          type="button"
          className="ui-pill ui-pill-green"
          onClick={() => {
            audioManager.playMenuConfirm();
            setScreen('TEAM_MANAGEMENT', 'TEAM_SELECT');
          }}
        >
          <span>Estratégia / Jogar</span>
          <ArrowRight size={14} />
        </button>
      </div>

      {showP2PLobby && <P2PLobbyModal onClose={() => setShowP2PLobby(false)} />}
    </div>
  );
};
