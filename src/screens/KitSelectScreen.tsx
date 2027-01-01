import React, { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, ArrowLeft, Play } from 'lucide-react';
import { getTeamById } from '../data/teams';
import { TeamCrest } from '../components/TeamCrest';
import { kitShowcaseDragRef } from '../game/PersistentCanvas';
import { p2pManager, useP2PStore } from '../services/p2pManager';
import { audioManager } from '../components/AudioManager';
import { useGameStore } from '../store/gameStore';

export const KitSelectScreen: React.FC = () => {
  const setScreen = useGameStore((s) => s.setScreen);
  const homeTeamId = useGameStore((s) => s.homeTeamId);
  const awayTeamId = useGameStore((s) => s.awayTeamId);
  const homeKitIndex = useGameStore((s) => s.homeKitIndex);
  const awayKitIndex = useGameStore((s) => s.awayKitIndex);
  const setHomeKit = useGameStore((s) => s.setHomeKit);
  const setAwayKit = useGameStore((s) => s.setAwayKit);

  const [focusedSide, setFocusedSide] = useState<'home' | 'away'>('home');
  const dragStateRef = useRef<{ side: 'home' | 'away'; lastX: number; pointerId: number } | null>(null);
  const p2pStatus = useP2PStore((s) => s.connectionStatus);
  const p2pRole = useP2PStore((s) => s.role);
  const isP2P = p2pStatus === 'connected';

  const homeTeam = getTeamById(homeTeamId);
  const awayTeam = getTeamById(awayTeamId);
  const homeKit = homeTeam.kits[homeKitIndex] ?? homeTeam.kits[0];
  const awayKit = awayTeam.kits[awayKitIndex] ?? awayTeam.kits[0];

  const cycleKit = (side: 'home' | 'away', dir: -1 | 1) => {
    if (isP2P && ((p2pRole === 'host' && side !== 'home') || (p2pRole === 'guest' && side !== 'away'))) {
      return;
    }
    audioManager.playMenuClick();
    if (side === 'home') {
      const next = (homeKitIndex + dir + 3) % 3;
      setHomeKit(next);
      if (isP2P && p2pRole === 'host') p2pManager.sendPrepUpdate('home', { kitIndex: next });
    } else {
      const next = (awayKitIndex + dir + 3) % 3;
      setAwayKit(next);
      if (isP2P && p2pRole === 'guest') p2pManager.sendPrepUpdate('away', { kitIndex: next });
    }
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
        e.preventDefault();
        cycleKit(focusedSide, -1);
      } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
        e.preventDefault();
        cycleKit(focusedSide, 1);
      } else if (e.code === 'Tab') {
        e.preventDefault();
        setFocusedSide((s) => (s === 'home' ? 'away' : 'home'));
      } else if (e.code === 'Enter') {
        e.preventDefault();
        audioManager.playMenuConfirm();
        setScreen(isP2P ? 'TEAM_MANAGEMENT' : 'LOADING');
      } else if (e.code === 'Escape') {
        e.preventDefault();
        audioManager.playMenuClick();
        setScreen('TEAM_MANAGEMENT', 'TEAM_SELECT');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [focusedSide, homeKitIndex, awayKitIndex, isP2P, p2pRole]);

  const renderSide = (side: 'home' | 'away') => {
    const isHome = side === 'home';
    const team = isHome ? homeTeam : awayTeam;
    const kit = isHome ? homeKit : awayKit;
    const kitIdx = isHome ? homeKitIndex : awayKitIndex;
    const isFocused = focusedSide === side;

    return (
      <div
        onClick={() => setFocusedSide(side)}
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 'clamp(4px, 1dvh, 8px)',
          minHeight: 0,
          overflow: 'hidden',
          opacity: isFocused ? 1 : 0.78,
          transition: 'opacity 0.14s ease',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0, maxWidth: '100%' }}>
          <TeamCrest team={team} size={26} />
          <span
            className="font-display"
            style={{
              fontSize: 'clamp(14px, 3vw, 18px)',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
            }}
          >
            {team.name}
          </span>
        </div>

        <div
          style={{
            width: '100%',
            flex: 1,
            minHeight: 0,
            touchAction: 'none',
            cursor: 'grab',
            display: 'flex',
            alignItems: 'flex-end',
            justifyContent: 'center',
            paddingBottom: 4,
          }}
          onPointerDown={(e) => {
            e.stopPropagation();
            setFocusedSide(side);
            try {
              e.currentTarget.setPointerCapture(e.pointerId);
            } catch {
              // ignore
            }
            dragStateRef.current = { side, lastX: e.clientX, pointerId: e.pointerId };
            kitShowcaseDragRef.isDragging = true;
          }}
          onPointerMove={(e) => {
            const d = dragStateRef.current;
            if (!d || d.pointerId !== e.pointerId) return;
            const dx = e.clientX - d.lastX;
            d.lastX = e.clientX;
            if (d.side === 'home') {
              kitShowcaseDragRef.homeRotOffset += dx * 0.014;
            } else {
              kitShowcaseDragRef.awayRotOffset += dx * 0.014;
            }
          }}
          onPointerUp={(e) => {
            if (dragStateRef.current?.pointerId === e.pointerId) {
              dragStateRef.current = null;
              kitShowcaseDragRef.isDragging = false;
            }
          }}
          onPointerCancel={(e) => {
            if (dragStateRef.current?.pointerId === e.pointerId) {
              dragStateRef.current = null;
              kitShowcaseDragRef.isDragging = false;
            }
          }}
        >
          <span
            style={{
              fontSize: 10,
              color: 'rgba(255,255,255,0.48)',
              letterSpacing: 0.5,
              pointerEvents: 'none',
              userSelect: 'none',
            }}
          >
            Arraste para girar ↔
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 'clamp(6px, 1.5vw, 12px)', flexShrink: 0 }}>
          <button
            type="button"
            aria-label="Uniforme anterior"
            className="ui-pill"
            style={{ padding: 6 }}
            onClick={(e) => {
              e.stopPropagation();
              cycleKit(side, -1);
            }}
          >
            <ChevronLeft size={16} />
          </button>

          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <span style={{ width: 12, height: 12, borderRadius: '50%', background: kit.shirt, border: '1px solid #fff' }} />
            <span style={{ width: 12, height: 12, borderRadius: '50%', background: kit.shorts, border: '1px solid #fff' }} />
            <span style={{ width: 12, height: 12, borderRadius: '50%', background: kit.socks, border: '1px solid #fff' }} />
            <span style={{ fontSize: 12, color: '#e8b84b', fontWeight: 600, marginLeft: 4 }}>
              Uniforme {kitIdx + 1}
            </span>
          </div>

          <button
            type="button"
            aria-label="Próximo uniforme"
            className="ui-pill"
            style={{ padding: 6 }}
            onClick={(e) => {
              e.stopPropagation();
              cycleKit(side, 1);
            }}
          >
            <ChevronRight size={16} />
          </button>
        </div>
      </div>
    );
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 25,
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        background:
          'linear-gradient(to bottom, rgba(7,24,15,0.78) 0%, rgba(7,24,15,0.08) 22%, rgba(7,24,15,0.08) 72%, rgba(7,24,15,0.85) 100%)',
        padding: 'clamp(8px, 2dvh, 18px) clamp(12px, 3vw, 28px)',
        gap: 'clamp(4px, 1dvh, 8px)',
      }}
    >
      <div style={{ textAlign: 'center', flexShrink: 0 }}>
        <h2 className="font-display" style={{ fontSize: 'clamp(18px, 3.5vw, 22px)', color: '#fff', letterSpacing: 1 }}>
          UNIFORMES
        </h2>
      </div>

      <div
        style={{
          flex: 1,
          display: 'grid',
          gridTemplateColumns: '1fr 1fr',
          gap: 'clamp(8px, 2vw, 16px)',
          minHeight: 0,
          overflow: 'hidden',
          margin: '2px 0',
        }}
      >
        {renderSide('home')}
        {renderSide('away')}
      </div>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <button
          className="ui-pill"
          onClick={() => {
            audioManager.playMenuClick();
            setScreen('TEAM_MANAGEMENT', 'TEAM_SELECT');
          }}
        >
          <ArrowLeft size={14} />
          <span>Voltar</span>
        </button>

        <button
          className="ui-pill ui-pill-green"
          onClick={() => {
            audioManager.playMenuConfirm();
            setScreen(isP2P ? 'TEAM_MANAGEMENT' : 'LOADING');
          }}
        >
          <Play size={14} />
          <span>Iniciar Partida</span>
        </button>
      </div>
    </div>
  );
};
