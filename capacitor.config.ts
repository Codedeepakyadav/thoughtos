// Starter Capacitor config to wrap ThoughtOS into native iOS & Android apps.
// Run: npm install @capacitor/core @capacitor/cli @capacitor/ios @capacitor/android
// Then: npx cap add ios && npx cap add android && npm run build && npx cap sync

const config = {
  appId: 'app.thoughtos.voice',
  appName: 'ThoughtOS',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
  },
  ios: {
    contentInset: 'always',
  },
};

export default config;
