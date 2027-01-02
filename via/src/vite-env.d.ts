/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/client" />
interface ImportMetaEnv {
  readonly VITE_FIREBASE_API_KEY?: string
  readonly VITE_FIREBASE_AUTH_DOMAIN?: string
  readonly VITE_FIREBASE_PROJECT_ID?: string
  readonly VITE_FIREBASE_APP_ID?: string
  readonly VITE_FIREBASE_MESSAGING_SENDER_ID?: string
  readonly VITE_FIREBASE_VAPID_KEY?: string
  readonly VITE_GAS_URL?: string
  /** '1' connects to the local Firebase emulators. Development only. */
  readonly VITE_EMULATORS?: string
  readonly VITE_WEATHER_PROVIDER?: 'open-meteo' | 'openweather'
}
declare module '@fontsource-variable/newsreader'
declare module '@fontsource-variable/newsreader/*'
declare module '@fontsource/alegreya-sans/*'
