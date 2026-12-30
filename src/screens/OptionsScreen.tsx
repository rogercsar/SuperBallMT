import React, { useEffect, useState } from 'react';
import { Volume2, Sliders, Gamepad2, Radio, Play, Square, ArrowLeft } from 'lucide-react';
import { RADIO_STATIONS } from '../data/radios';
import { SKY_OPTIONS } from '../data/skys';
import { audioManager, useAudioStatusStore } from '../components/AudioManager';
import { DifficultyLevel, GamepadPreset, GraphicsQuality, InputDeviceMode, useGameStore } from '../store/gameStore';

type OptionsTab = 'audio' | 'gameplay' | 'controls';

export const OptionsScreen: React.FC = () => {
  const options = useGameStore((s) => s.options);
  const autoQuality = useGameStore((s) => s.autoQuality);
  const deviceProfile = useGameStore((s) => s.deviceProfile);
  const updateOptions = useGameStore((s) => s.updateOptions);
  const setAutoQuality = useGameStore((s) => s.setAutoQuality);
  const returnScreen = useGameStore((s) => s.returnScreen);
  const setScreen = useGameStore((s) => s.setScreen);

  const [tab, setTab] = useState<OptionsTab>('audio');
  const [connectedGamepad, setConnectedGamepad] = useState<string | null>(null);
  const radioStatus = useAudioStatusStore((s) => s.radioStatus);
  const radioError = useAudioStatusStore((s) => s.radioError);

  useEffect(() => {
    if (tab !== 'controls') return;
    const poll = () => {
      const pads = navigator.getGamepads?.() ?? [];
      const first = Array.from(pads).find((p) => p && p.connected);
      setConnectedGamepad(first ? first.id : null);
    };
    poll();
    const id = window.setInterval(poll, 450);
    window.addEventListener('gamepadconnected', poll);
    window.addEventListener('gamepaddisconnected', poll);
    return () => {
      window.clearInterval(id);
      window.removeEventListener('gamepadconnected', poll);
      window.removeEventListener('gamepaddisconnected', poll);
    };
  }, [tab]);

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
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
        <span style={{ color: '#e2e8f0', fontWeight: 500 }}>{label}</span>
        <span className="tabular" style={{ color: '#facc15', fontWeight: 700 }}>{Math.round(value * 100)}%</span>
      </div>
      <input
        type="range"
        className="ui-range"
        min={0}
        max={1}
        step={0.05}
        value={value}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        onInput={(e) => onChange(parseFloat((e.target as HTMLInputElement).value))}
      />
    </div>
  );

  return (
    <div className="ui-backdrop" style={{ zIndex: 35, padding: '18px 28px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h2 className="font-display" style={{ fontSize: 24, color: '#fff' }}>OPÇÕES</h2>

        <div style={{ display: 'flex', gap: 6 }}>
          <button
            className={`ui-pill ${tab === 'audio' ? 'ui-pill-primary' : ''}`}
            style={{ padding: '6px 14px', fontSize: 12 }}
            onClick={() => setTab('audio')}
          >
            <Volume2 size={13} />
            <span>Áudio</span>
          </button>
          <button
            className={`ui-pill ${tab === 'gameplay' ? 'ui-pill-primary' : ''}`}
            style={{ padding: '6px 14px', fontSize: 12 }}
            onClick={() => setTab('gameplay')}
          >
            <Sliders size={13} />
            <span>Jogo</span>
          </button>
          <button
            className={`ui-pill ${tab === 'controls' ? 'ui-pill-primary' : ''}`}
            style={{ padding: '6px 14px', fontSize: 12 }}
            onClick={() => setTab('controls')}
          >
            <Gamepad2 size={13} />
            <span>Controles</span>
          </button>
        </div>

        <button className="ui-pill" style={{ padding: '6px 14px', fontSize: 12 }} onClick={handleBack}>
          <ArrowLeft size={13} />
          <span>Voltar</span>
        </button>
      </div>

      <div className="ui-surface" style={{ flex: 1, margin: '12px 0', padding: '18px 22px', overflowY: 'auto', maxWidth: 880, width: '100%', alignSelf: 'center' }}>
        {tab === 'audio' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
              {renderSlider('Volume Geral', options.masterVolume, (v) => {
                updateOptions({ masterVolume: v });
                audioManager.syncAllVolumes();
              })}
              {renderSlider('Música / Rádio', options.musicVolume, (v) => {
                updateOptions({ musicVolume: v });
                audioManager.syncAllVolumes();
              })}
              {renderSlider('Efeitos', options.sfxVolume, (v) => {
                updateOptions({ sfxVolume: v });
                audioManager.syncAllVolumes();
              })}
              {renderSlider('Torcida', options.crowdVolume, (v) => {
                updateOptions({ crowdVolume: v });
                audioManager.syncAllVolumes();
              })}
            </div>

            <div style={{ borderTop: '1px solid rgba(255,255,255,0.1)', paddingTop: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 600, color: '#facc15' }}>
                  <Radio size={15} />
                  <span>Rádios Online</span>
                </div>
                <button
                  className={`ui-pill ${options.radioEnabled ? 'ui-pill-red' : 'ui-pill-green'}`}
                  style={{ padding: '5px 14px', fontSize: 11 }}
                  onClick={() => {
                    if (options.radioEnabled) {
                      updateOptions({ radioEnabled: false });
                      audioManager.stopRadio();
                    } else {
                      const station = RADIO_STATIONS.find((r) => r.id === options.selectedRadioId) ?? RADIO_STATIONS[0];
                      const url = options.selectedRadioId === 'custom' && options.customRadioUrl ? options.customRadioUrl : station.url;
                      updateOptions({ radioEnabled: true });
                      audioManager.playRadio(url);
                    }
                  }}
                >
                  {options.radioEnabled ? <Square size={11} /> : <Play size={11} />}
                  <span>{options.radioEnabled ? 'Parar' : 'Tocar'}</span>
                </button>
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {RADIO_STATIONS.map((r) => (
                  <button
                    key={r.id}
                    className={`ui-pill ${options.selectedRadioId === r.id ? 'ui-pill-primary' : ''}`}
                    style={{ padding: '5px 12px', fontSize: 11 }}
                    onClick={() => {
                      updateOptions({ selectedRadioId: r.id, radioEnabled: true });
                      audioManager.playRadio(r.url);
                    }}
                  >
                    {r.name} • {r.style}
                  </button>
                ))}
              </div>

              <div style={{ display: 'flex', gap: 8 }}>
                <input
                  type="url"
                  placeholder="Link de rádio personalizada (https://...)"
                  value={options.customRadioUrl}
                  onChange={(e) => updateOptions({ customRadioUrl: e.target.value })}
                  style={{
                    flex: 1,
                    padding: '8px 12px',
                    borderRadius: 9999,
                    background: 'rgba(15,23,42,0.7)',
                    border: '1px solid rgba(255,255,255,0.16)',
                    color: '#fff',
                    fontSize: 12,
                    outline: 'none',
                  }}
                />
                <button
                  className="ui-pill ui-pill-green"
                  style={{ padding: '6px 14px', fontSize: 11 }}
                  disabled={!options.customRadioUrl.trim()}
                  onClick={() => {
                    const url = options.customRadioUrl.trim();
                    if (!url) return;
                    updateOptions({ selectedRadioId: 'custom', radioEnabled: true });
                    audioManager.playRadio(url);
                  }}
                >
                  Tocar
                </button>
              </div>
              {radioStatus === 'loading' && (
                <div style={{ fontSize: 11, color: '#facc15' }}>Conectando à rádio online...</div>
              )}
              {radioStatus === 'playing' && (
                <div style={{ fontSize: 11, color: '#4ade80' }}>Rádio transmitindo ao vivo.</div>
              )}
              {radioStatus === 'error' && radioError && (
                <div role="alert" style={{ fontSize: 11, color: '#fca5a5' }}>{radioError}</div>
              )}
            </div>
          </div>
        )}

        {tab === 'gameplay' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 18 }}>
              <div>
                <div style={{ fontSize: 10, color: '#94a3b8', marginBottom: 6 }}>
                  GRÁFICOS • <span style={{ color: '#38bdf8' }}>{deviceProfile.label}</span>
                  {deviceProfile.details ? ` (${deviceProfile.details})` : ''}
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  <button
                    className={`ui-pill ${autoQuality ? 'ui-pill-green' : ''}`}
                    style={{ padding: '5px 12px', fontSize: 11 }}
                    onClick={() => setAutoQuality(true)}
                  >
                    Auto ({deviceProfile.recommendedQuality === 'low' ? 'Baixa' : deviceProfile.recommendedQuality === 'medium' ? 'Média' : 'Alta'})
                  </button>
                  {(['low', 'medium', 'high'] as GraphicsQuality[]).map((q) => (
                    <button
                      key={q}
                      className={`ui-pill ${!autoQuality && options.graphicsQuality === q ? 'ui-pill-primary' : ''}`}
                      style={{ padding: '5px 12px', fontSize: 11 }}
                      onClick={() => updateOptions({ graphicsQuality: q })}
                    >
                      {q === 'low' ? 'Baixa' : q === 'medium' ? 'Média' : 'Alta'}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div style={{ fontSize: 10, color: '#94a3b8', marginBottom: 6 }}>DIFICULDADE</div>
                <div style={{ display: 'flex', gap: 6 }}>
                  {(
                    [
                      { id: 'amador', label: 'Amador' },
                      { id: 'profissional', label: 'Pro' },
                      { id: 'varzea_braba', label: 'Braba' },
                    ] as { id: DifficultyLevel; label: string }[]
                  ).map((d) => (
                    <button
                      key={d.id}
                      className={`ui-pill ${options.difficulty === d.id ? 'ui-pill-primary' : ''}`}
                      style={{ padding: '5px 12px', fontSize: 11 }}
                      onClick={() => updateOptions({ difficulty: d.id })}
                    >
                      {d.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div style={{ fontSize: 10, color: '#94a3b8', marginBottom: 6 }}>CÂMERA</div>
                <div style={{ display: 'flex', gap: 6 }}>
                  {(
                    [
                      { id: 'broadcast', label: 'TV' },
                      { id: 'third_person', label: '3ª Pessoa' },
                      { id: 'first_person', label: '1ª Pessoa' },
                    ] as const
                  ).map((c) => (
                    <button
                      key={c.id}
                      className={`ui-pill ${options.cameraMode === c.id ? 'ui-pill-primary' : ''}`}
                      style={{ padding: '5px 12px', fontSize: 11 }}
                      onClick={() => updateOptions({ cameraMode: c.id })}
                    >
                      {c.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div style={{ borderTop: '1px solid rgba(255,255,255,0.1)', paddingTop: 12 }}>
              <div style={{ fontSize: 10, color: '#94a3b8', marginBottom: 6 }}>CÉU / CLIMA</div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {SKY_OPTIONS.map((sky) => (
                  <button
                    key={sky.id}
                    className={`ui-pill ${options.skyId === sky.id ? 'ui-pill-primary' : ''}`}
                    style={{ padding: '5px 10px', fontSize: 11 }}
                    onClick={() => updateOptions({ skyId: sky.id })}
                  >
                    {sky.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {tab === 'controls' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                padding: '8px 12px',
                borderRadius: 10,
                background: connectedGamepad ? 'rgba(34,197,94,0.12)' : 'rgba(15,23,42,0.55)',
                border: `1px solid ${connectedGamepad ? 'rgba(34,197,94,0.45)' : 'rgba(255,255,255,0.1)'}`,
                fontSize: 12,
              }}
            >
              <span style={{ color: connectedGamepad ? '#86efac' : '#94a3b8' }}>
                {connectedGamepad
                  ? `Controle USB/Bluetooth conectado: ${connectedGamepad}`
                  : 'Nenhum controle USB/Bluetooth detectado (conecte e aperte qualquer botão)'}
              </span>
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, alignItems: 'center', borderBottom: '1px solid rgba(255,255,255,0.1)', paddingBottom: 12 }}>
              <div>
                <div style={{ fontSize: 10, color: '#94a3b8', marginBottom: 4 }}>ENTRADA PRINCIPAL</div>
                <div style={{ display: 'flex', gap: 6 }}>
                  {(
                    [
                      { id: 'auto', label: 'Auto (Ambos)' },
                      { id: 'keyboard', label: 'Teclado' },
                      { id: 'gamepad', label: 'Controle USB/BT' },
                    ] as { id: InputDeviceMode; label: string }[]
                  ).map((d) => (
                    <button
                      key={d.id}
                      className={`ui-pill ${options.inputDevice === d.id ? 'ui-pill-primary' : ''}`}
                      style={{ padding: '5px 10px', fontSize: 11 }}
                      onClick={() => updateOptions({ inputDevice: d.id })}
                    >
                      {d.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div style={{ fontSize: 10, color: '#94a3b8', marginBottom: 4 }}>LAYOUT USB / BLUETOOTH</div>
                <div style={{ display: 'flex', gap: 6 }}>
                  {(
                    [
                      { id: 'standard', label: 'Padrão PS/Xbox' },
                      { id: 'classic_pes', label: 'PES Clássico' },
                    ] as { id: GamepadPreset; label: string }[]
                  ).map((p) => (
                    <button
                      key={p.id}
                      className={`ui-pill ${options.gamepadPreset === p.id ? 'ui-pill-primary' : ''}`}
                      style={{ padding: '5px 10px', fontSize: 11 }}
                      onClick={() => updateOptions({ gamepadPreset: p.id })}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div style={{ fontSize: 10, color: '#94a3b8', marginBottom: 4 }}>VIBRAÇÃO</div>
                <button
                  className={`ui-pill ${options.gamepadVibration ? 'ui-pill-green' : ''}`}
                  style={{ padding: '5px 12px', fontSize: 11 }}
                  onClick={() => updateOptions({ gamepadVibration: !options.gamepadVibration })}
                >
                  {options.gamepadVibration ? 'Ativada' : 'Desativada'}
                </button>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, borderBottom: '1px solid rgba(255,255,255,0.1)', paddingBottom: 12 }}>
              {renderSlider('Zona Morta do Analógico', options.gamepadDeadzone, (v) =>
                updateOptions({ gamepadDeadzone: Math.max(0.05, Math.min(0.45, v)) })
              )}

              <div>
                <div style={{ fontSize: 10, color: '#94a3b8', marginBottom: 4 }}>PAD VIRTUAL MOBILE</div>
                <div style={{ display: 'flex', gap: 6 }}>
                  {(
                    [
                      { id: 'auto', label: 'Auto' },
                      { id: 'on', label: 'Sempre' },
                      { id: 'off', label: 'Oculto' },
                    ] as const
                  ).map((m) => (
                    <button
                      key={m.id}
                      className={`ui-pill ${options.touchControlsMode === m.id ? 'ui-pill-primary' : ''}`}
                      style={{ padding: '5px 12px', fontSize: 11 }}
                      onClick={() => updateOptions({ touchControlsMode: m.id })}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center', borderBottom: '1px solid rgba(255,255,255,0.1)', paddingBottom: 10 }}>
              <div style={{ fontSize: 10, color: '#94a3b8' }}>TECLADO 1P vs 2P:</div>
              <button
                className={`ui-pill ${options.p1Scheme === 'wasd' ? 'ui-pill-primary' : ''}`}
                style={{ padding: '4px 12px', fontSize: 11 }}
                onClick={() => updateOptions({ p1Scheme: 'wasd' })}
              >
                P1: WASD | P2: Setas
              </button>
              <button
                className={`ui-pill ${options.p1Scheme === 'arrows' ? 'ui-pill-primary' : ''}`}
                style={{ padding: '4px 12px', fontSize: 11 }}
                onClick={() => updateOptions({ p1Scheme: 'arrows' })}
              >
                P1: Setas | P2: WASD
              </button>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, fontSize: 12 }}>
              <div>
                <div style={{ color: '#facc15', fontWeight: 700, marginBottom: 4 }}>TECLADO (P1 / P2 LOCAL)</div>
                <div style={{ color: '#cbd5e1', lineHeight: 1.7 }}>
                  <b>P1:</b> Espaço/X Passe • Shift/K Chute • F/Z Cruz. • G Lançamento<br />
                  <b>Extras:</b> T Tabelinha • V Drible • E Correr • Q Trocar • C Câmera • P/Esc Pausa<br />
                  <b>P2:</b> M/Num0 Passe • ,/Num1 Chute • ./Num2 Cruz. • ;/Num4 Lanç. • //Num3 Trocar
                </div>
              </div>
              <div>
                <div style={{ color: '#38bdf8', fontWeight: 700, marginBottom: 4 }}>
                  CONTROLE USB / BLUETOOTH ({options.gamepadPreset === 'classic_pes' ? 'PES CLÁSSICO' : 'PADRÃO'})
                </div>
                <div style={{ color: '#cbd5e1', lineHeight: 1.7 }}>
                  <b>Analógico / D-Pad:</b> Mover • <b>R1/R2:</b> Correr • <b>L1:</b> Trocar • <b>L2:</b> Drible<br />
                  <b>✕/A:</b> Passe • <b>□/X:</b> Chute • <b>{options.gamepadPreset === 'classic_pes' ? '△/Y' : '◯/B'}:</b> Cruzamento • <b>{options.gamepadPreset === 'classic_pes' ? '◯/B' : '△/Y'}:</b> Lanç.<br />
                  <b>Select:</b> Câmera • <b>Start:</b> Pausa
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
