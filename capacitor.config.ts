import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.connectgrc.app',
  appName: 'ConnectGRC',
  webDir: 'out',
  android: {
    allowMixedContent: true,
    backgroundColor: '#0B1020',
  },
};

export default config;
