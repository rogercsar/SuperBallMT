import React, { useEffect } from 'react';
import { PersistentCanvas } from './game/PersistentCanvas';
import { useGameStore } from './store/gameStore';
import { audioManager } from './components/AudioManager';
import { HUD } from './components/HUD';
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
import { PostMatchScreen } from './screens/PostMatchScreen';

export const App: React.FC = () => {
  const screen = useGameStore((s) => s.screen);

  useEffect(() => {
    audioManager.syncScreenAudio(screen);
  }, [screen]);

  return (
    <div style={{ width: '100vw', height: '100vh', position: 'relative', overflow: 'hidden' }}>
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
      {(screen === 'MATCH' || screen === 'TRAINING') && <HUD />}
      {screen === 'PAUSE' && <PauseScreen />}
      {screen === 'POST_MATCH' && <PostMatchScreen />}
    </div>
  );
};

export default App;
