import React, { useEffect } from 'react';
import { PersistentCanvas } from './game/PersistentCanvas';
import { useGameStore } from './store/gameStore';
import { audioManager } from './components/AudioManager';
import { p2pManager, useP2PStore } from './services/p2pManager';
import { HUD } from './components/HUD';
import { ErrorBoundary } from './components/ErrorBoundary';
import { SplashScreen } from './screens/SplashScreen';
import { AuthScreen } from './screens/AuthScreen';
import { TitleScreen } from './screens/TitleScreen';
import { MainMenuScreen } from './screens/MainMenuScreen';
import { ProfileScreen } from './screens/ProfileScreen';
import { CopaMTScreen } from './screens/CopaMTScreen';
import { OptionsScreen } from './screens/OptionsScreen';
import { TeamSelectScreen } from './screens/TeamSelectScreen';
import { TeamManagementScreen } from './screens/TeamManagementScreen';
import { KitSelectScreen } from './screens/KitSelectScreen';
import { LoadingScreen } from './screens/LoadingScreen';
import { PauseScreen } from './screens/PauseScreen';
import { TrainingSelectScreen } from './screens/TrainingSelectScreen';
import { PostMatchScreen } from './screens/PostMatchScreen';
import { HalfTimeScreen } from './screens/HalfTimeScreen';

export const App: React.FC = () => {
  const screen = useGameStore((s) => s.screen);
  const currentProfile = useGameStore((s) => s.currentProfile);
  const incomingInvite = useP2PStore((s) => s.incomingInvite);

  useEffect(() => {
    audioManager.syncScreenAudio(screen);
  }, [screen]);

  useEffect(() => {
    if (currentProfile?.id && currentProfile?.username) {
      p2pManager.connectLobby(
        currentProfile.id,
        currentProfile.username,
        currentProfile.favorite_team_id || 'coxipo'
      );
    }
  }, [currentProfile?.id, currentProfile?.username, currentProfile?.favorite_team_id]);

  return (
    <ErrorBoundary>
    <div style={{ position: 'fixed', inset: 0, width: '100%', height: '100%', overflow: 'hidden' }}>
      <PersistentCanvas />

      {screen === 'SPLASH' && <SplashScreen />}
      {screen === 'AUTH' && <AuthScreen />}
      {screen === 'TITLE' && <TitleScreen />}
      {screen === 'MAIN_MENU' && <MainMenuScreen />}
      {screen === 'PROFILE' && <ProfileScreen />}
      {screen === 'COPA_MT' && <CopaMTScreen />}
      {screen === 'OPTIONS' && <OptionsScreen />}
      {screen === 'TEAM_SELECT' && <TeamSelectScreen />}
      {screen === 'TEAM_MANAGEMENT' && <TeamManagementScreen />}
      {screen === 'KIT_SELECT' && <KitSelectScreen />}
      {screen === 'LOADING' && <LoadingScreen />}
      {screen === 'TRAINING_SELECT' && <TrainingSelectScreen />}
      {(screen === 'MATCH' || screen === 'TRAINING') && <HUD />}
      {screen === 'MATCH' && <HalfTimeScreen />}
      {screen === 'PAUSE' && <PauseScreen />}
      {screen === 'POST_MATCH' && <PostMatchScreen />}

      {incomingInvite && screen !== 'MATCH' && (
        <div
          className="ui-fade-up"
          style={{
            position: 'fixed',
            top: 16,
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 60,
            background: 'rgba(7, 24, 15, 0.9)',
            border: '1px solid rgba(232, 184, 75, 0.7)',
            borderRadius: 9999,
            padding: '8px 18px',
            display: 'flex',
            alignItems: 'center',
            gap: 12,
          }}
        >
          <span style={{ fontSize: 12, color: '#fff', fontWeight: 600 }}>
            Desafio P2P de <b style={{ color: '#e8b84b' }}>{incomingInvite.fromName}</b>
          </span>
          <button
            className="ui-pill ui-pill-green"
            style={{ padding: '4px 12px', fontSize: 11 }}
            onClick={() => {
              audioManager.playMenuConfirm();
              p2pManager.acceptInvite(incomingInvite);
            }}
          >
            Aceitar
          </button>
          <button
            className="ui-pill ui-pill-red"
            style={{ padding: '4px 12px', fontSize: 11 }}
            onClick={() => {
              audioManager.playMenuClick();
              p2pManager.declineInvite(incomingInvite);
            }}
          >
            Recusar
          </button>
        </div>
      )}
    </div>
    </ErrorBoundary>
  );
};

export default App;
