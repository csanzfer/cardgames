import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.cardgames.barajaclasica',
  appName: 'Baraja Clásica',
  webDir: 'dist/web/browser',
  server: {
    androidScheme: 'https',
  },
  plugins: {
    StatusBar: {
      style: 'DARK',
      backgroundColor: '#06261a',
    },
  },
};

export default config;
