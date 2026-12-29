/// <reference types="vite/client" />

interface ElectronAPI {
  isElectron: boolean;
  quitApp: () => void;
  toggleFullscreen: () => void;
}

interface Window {
  electronAPI?: ElectronAPI;
}
