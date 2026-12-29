import React, { useEffect, useState } from 'react';
import { Volume2, Sliders, Gamepad2 } from 'lucide-react';
import { SKY_OPTIONS } from '../data/skys';
import { audioManager } from '../components/AudioManager';
import { CameraMode, DifficultyLevel, GraphicsQuality, useGameStore } from '../store/gameStore';

type OptionsTab = 'audio' | 'gameplay' | 'controls';

export const OptionsScreen: React.FC = () => {
  const options = useGameStore((s) => s.options);
  const updateOptions = useGameStore((s) => s.updateOptions);
  const returnScreen = useGameStore((s) => s.returnScreen);
  const setScreen = useGameStore((s) => s.setScreen);

  const [tab, setTab] = useState<OptionsTab>('audio');

  const handleBack = () => {
    audioManager.playMenuClick();
    setScreen(returnScreen === 'PAUSE' ? 'PAUSE' : 'MAIN_MENU');
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        e.preventDefault();
        handleBack();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [returnScreen]);

  const renderSlider = (label: string, value: number, onChange: (v: number) => void) => (
    <div
      style={{
        padding: '14px 18px',
        background: 'rgba(2, 10, 28, 0.72)',
        border: '1px solid rgba(56, 189, 248, 0.3)',
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
        <span className="font-display" style={{ fontSize: 15, color: '#fff' }}>{label}</span>
        <span
          className="font-display"
          style={{
            background: '#facc15',
            color: '#020617',
            padding: '2px 10px',
            fontSize: 13,
            textShadow: 'none',
          }}
        >
          {Math.round(value * 100)}%
        </span>
      </div>
      <input
        type="range"
        className="bp-range"
        min={0}
        max={1}
        step={0.05}
        value={value}
        onChange={(e) => onChange(parseFloat(e.target.value))}
      />
    </div>
  );

  return (
    <div className="ps2-backdrop" style={{ zIndex: 35 }}>
      <div className="ps2-top-bar">
        <span className="font-display" style={{ fontSize: 12, color: '#38bdf8' }}>SISTEMA</span>
        <h2 className="font-display" style={{ fontSize: 22, color: '#facc15' }}>OPÇÕES DE JOGO</h2>
        <button className="bp-btn" style={{ padding: '5px 14px', fontSize: 12 }} onClick={handleBack}>
          <span>VOLTAR</span>
        </button>
      </div>

      <div
        style={{
          flex: 1,
          padding: '18px 40px',
          display: 'flex',
          flexDirection: 'column',
          gap: 14,
          maxWidth: 980,
          width: '100%',
          margin: '0 auto',
          minHeight: 0,
        }}
      >
        <div style={{ display: 'flex', gap: 10 }}>
          <button
            className={`bp-btn ${tab === 'audio' ? 'bp-btn-primary' : ''}`}
            onClick={() => {
              audioManager.playMenuClick();
              setTab('audio');
            }}
          >
            <Volume2 size={16} />
            <span>ÁUDIO</span>
          </button>
          <button
            className={`bp-btn ${tab === 'gameplay' ? 'bp-btn-primary' : ''}`}
            onClick={() => {
              audioManager.playMenuClick();
              setTab('gameplay');
            }}
          >
            <Sliders size={16} />
            <span>GRÁFICOS & PARTIDA</span>
          </button>
          <button
            className={`bp-btn ${tab === 'controls' ? 'bp-btn-primary' : ''}`}
            onClick={() => {
              audioManager.playMenuClick();
              setTab('controls');
            }}
          >
            <Gamepad2 size={16} />
            <span>CONTROLES</span>
          </button>
        </div>

        <div className="ps2-panel" style={{ flex: 1, padding: 22, overflowY: 'auto' }}>
          {tab === 'audio' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              {renderSlider('VOLUME GERAL (MASTER)', options.masterVolume, (v) => updateOptions({ masterVolume: v }))}
              {renderSlider('EFEITOS SONOROS (CHUTE / APITO)', options.sfxVolume, (v) => updateOptions({ sfxVolume: v }))}
              {renderSlider('TORCIDA NO ESTÁDIO', options.crowdVolume, (v) => updateOptions({ crowdVolume: v }))}
            </div>
          )}

          {tab === 'gameplay' && (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 20 }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <div className="font-display" style={{ fontSize: 15, color: '#22c55e', marginBottom: 4 }}>
                  QUALIDADE GRÁFICA 3D
                </div>
                {(['low', 'medium', 'high'] as GraphicsQuality[]).map((q) => (
                  <button
                    key={q}
                    className={`bp-btn ${options.graphicsQuality === q ? 'bp-btn-primary' : ''}`}
                    style={{ width: '100%', justifyContent: 'flex-start', fontSize: 13 }}
                    onClick={() => {
                      audioManager.playMenuClick();
                      updateOptions({ graphicsQuality: q });
                    }}
                  >
                    <span>{q === 'low' ? 'Baixa (Máximo FPS)' : q === 'medium' ? 'Média' : 'Alta (Sombras + Bloom)'}</span>
                  </button>
                ))}

                <div className="font-display" style={{ fontSize: 15, color: '#facc15', marginTop: 10 }}>
                  TIPO DE CÂMERA (TECLA C NO JOGO)
                </div>
                {(
                  [
                    { id: 'broadcast', label: 'Transmissão (TV Clássica)' },
                    { id: 'third_person', label: '3ª Pessoa (Atrás do Jogador)' },
                    { id: 'first_person', label: '1ª Pessoa (Visão do Jogador)' },
                  ] as { id: CameraMode; label: string }[]
                ).map((cam) => (
                  <button
                    key={cam.id}
                    className={`bp-btn ${options.cameraMode === cam.id ? 'bp-btn-primary' : ''}`}
                    style={{ width: '100%', justifyContent: 'flex-start', fontSize: 13 }}
                    onClick={() => {
                      audioManager.playMenuClick();
                      updateOptions({ cameraMode: cam.id });
                    }}
                  >
                    <span>{cam.label}</span>
                  </button>
                ))}
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div className="font-display" style={{ fontSize: 15, color: '#facc15' }}>
                  DURAÇÃO DA PARTIDA
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  {([2, 3, 5] as const).map((mins) => (
                    <button
                      key={mins}
                      className={`bp-btn ${options.matchDurationMinutes === mins ? 'bp-btn-primary' : ''}`}
                      style={{ flex: 1, fontSize: 13 }}
                      onClick={() => {
                        audioManager.playMenuClick();
                        updateOptions({ matchDurationMinutes: mins });
                      }}
                    >
                      <span>{mins} MIN</span>
                    </button>
                  ))}
                </div>

                <div className="font-display" style={{ fontSize: 15, color: '#38bdf8', marginTop: 8 }}>
                  NÍVEL DA CPU
                </div>
                {(
                  [
                    { id: 'amador', label: 'Amador' },
                    { id: 'profissional', label: 'Profissional' },
                    { id: 'varzea_braba', label: 'Várzea Braba' },
                  ] as { id: DifficultyLevel; label: string }[]
                ).map((d) => (
                  <button
                    key={d.id}
                    className={`bp-btn ${options.difficulty === d.id ? 'bp-btn-primary' : ''}`}
                    style={{ width: '100%', justifyContent: 'flex-start', fontSize: 13 }}
                    onClick={() => {
                      audioManager.playMenuClick();
                      updateOptions({ difficulty: d.id });
                    }}
                  >
                    <span>{d.label}</span>
                  </button>
                ))}

                <div className="font-display" style={{ fontSize: 15, color: '#22c55e', marginTop: 10 }}>
                  CÉU / CLIMA DO ESTÁDIO
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
                  {SKY_OPTIONS.map((sky) => (
                    <button
                      key={sky.id}
                      className={`bp-btn ${options.skyId === sky.id ? 'bp-btn-primary' : ''}`}
                      style={{ fontSize: 11, padding: '6px 8px' }}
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
            </div>
          )}

          {tab === 'controls' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 14px', background: 'rgba(2,10,28,0.72)', border: '1px solid rgba(56,189,248,0.35)' }}>
                <span className="font-display" style={{ fontSize: 13, color: '#22c55e' }}>
                  CONTROLE VIRTUAL MOBILE (PS2 PAD):
                </span>
                <div style={{ display: 'flex', gap: 6 }}>
                  {(
                    [
                      { id: 'auto', label: 'AUTO' },
                      { id: 'on', label: 'SEMPRE' },
                      { id: 'off', label: 'OCULTO' },
                    ] as const
                  ).map((m) => (
                    <button
                      key={m.id}
                      className={`bp-btn ${options.touchControlsMode === m.id ? 'bp-btn-primary' : ''}`}
                      style={{ padding: '5px 10px', fontSize: 11 }}
                      onClick={() => {
                        audioManager.playMenuClick();
                        updateOptions({ touchControlsMode: m.id });
                      }}
                    >
                      <span>{m.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 14px', background: 'rgba(2,10,28,0.72)', border: '1px solid rgba(56,189,248,0.35)' }}>
                <span className="font-display" style={{ fontSize: 14, color: '#facc15' }}>
                  ESQUEMA DO JOGADOR 1 (EM 1P vs 2P):
                </span>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button
                    className={`bp-btn ${options.p1Scheme === 'wasd' ? 'bp-btn-primary' : ''}`}
                    style={{ padding: '6px 12px', fontSize: 12 }}
                    onClick={() => {
                      audioManager.playMenuClick();
                      updateOptions({ p1Scheme: 'wasd' });
                    }}
                  >
                    <span>P1: WASD | P2: SETAS</span>
                  </button>
                  <button
                    className={`bp-btn ${options.p1Scheme === 'arrows' ? 'bp-btn-primary' : ''}`}
                    style={{ padding: '6px 12px', fontSize: 12 }}
                    onClick={() => {
                      audioManager.playMenuClick();
                      updateOptions({ p1Scheme: 'arrows' });
                    }}
                  >
                    <span>P1: SETAS | P2: WASD</span>
                  </button>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 18 }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <div className="font-display" style={{ fontSize: 15, color: '#facc15' }}>
                    JOGADOR 1 (CASA)
                  </div>
                  {[
                    [options.p1Scheme === 'wasd' ? 'WASD (ou Setas em 1P)' : 'Setas (ou WASD em 1P)', 'Movimentar / Mirar'],
                    ['Espaço / X', 'Passe / Cabeceio / Bote'],
                    ['Shift Esq / K', 'Chute / Carrinho'],
                    ['F / Z', 'Cruzamento / Lançamento'],
                    ['T / V', 'Tabelinha / Drible'],
                    ['E / Q', 'Correr / Trocar Jogador'],
                  ].map(([k, desc]) => (
                    <div
                      key={k}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        padding: '6px 10px',
                        background: 'rgba(2,10,28,0.72)',
                        border: '1px solid rgba(56,189,248,0.25)',
                        fontSize: 12,
                      }}
                    >
                      <span className="font-display" style={{ color: '#facc15' }}>{k}</span>
                      <span>{desc}</span>
                    </div>
                  ))}
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <div className="font-display" style={{ fontSize: 15, color: '#38bdf8' }}>
                    JOGADOR 2 (VISITANTE — 1P vs 2P)
                  </div>
                  {[
                    [options.p1Scheme === 'wasd' ? 'Setas (↑↓←→)' : 'WASD', 'Movimentar / Mirar'],
                    ['M / Numpad 0', 'Passe / Cabeceio / Bote'],
                    ['Vírgula (,) / Numpad 1', 'Chute / Carrinho'],
                    ['Ponto (.) / Numpad 2', 'Cruzamento / Lançamento'],
                    ['Shift Dir / Numpad 3', 'Correr / Trocar Jogador'],
                    ['Gamepad 2', 'Suporte automático P2'],
                  ].map(([k, desc]) => (
                    <div
                      key={k}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        padding: '6px 10px',
                        background: 'rgba(2,10,28,0.72)',
                        border: '1px solid rgba(56,189,248,0.25)',
                        fontSize: 12,
                      }}
                    >
                      <span className="font-display" style={{ color: '#38bdf8' }}>{k}</span>
                      <span>{desc}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="ps2-footer-bar">
        <span><b style={{ color: '#ef4444' }}>ESC</b> Voltar</span>
        <span style={{ color: '#94a3b8' }}>CONFIGURAÇÕES</span>
      </div>
    </div>
  );
};
