import type { CapacitorConfig } from '@capacitor/cli';

// Мобильное приложение Tinker Stack (этап 10А — Android, дальше iOS). appId закрепляется за приложением в Google Play
// при первой загрузке — потом не менять. Сборка для приложения — npm run build:app (относительные пути, base './').
const config: CapacitorConfig = {
  appId: 'com.severgames.tinkerstack',
  appName: 'Tinker Stack',
  webDir: 'dist',
  // Цвет фона игры (C.wallBottom в src/ui/theme.ts — фон Phaser): виден под системными панелями, пока грузится веб-вью.
  backgroundColor: '#22150d',
  ios: {
    // Веб-вью под вырезом и полоской «домой»: безопасную зону игра считает сама (env(safe-area-inset-*), viewport.ts).
    contentInset: 'never',
    backgroundColor: '#22150d',
  },
  android: {
    backgroundColor: '#22150d',
    // Edge-to-edge (Android 15+ требует): отступы веб-вью под системные панели и вырез ставит MainActivity сама,
    // встроенные отступы Capacitor выключены.
    adjustMarginsForEdgeToEdge: 'disable',
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 1500,
      launchAutoHide: false, // прячет игра после первого кадра (src/main.ts)
      backgroundColor: '#22150d',
      showSpinner: false,
    },
  },
};

export default config;
