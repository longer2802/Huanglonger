/// <reference types="vite/client" />
declare const __APP_VERSION__: string
declare const __BUILD_TIME__: string
interface ImportMetaEnv {
  readonly VITE_ENABLE_FIREBASE?: string
  readonly VITE_FIREBASE_API_KEY?: string
  readonly VITE_FIREBASE_AUTH_DOMAIN?: string
  readonly VITE_FIREBASE_PROJECT_ID?: string
  readonly VITE_FIREBASE_APP_ID?: string
  readonly VITE_FIREBASE_MESSAGING_SENDER_ID?: string
  readonly VITE_USE_EMULATORS?: string
  readonly VITE_DEV_SIM?: string
  readonly VITE_CONTACT?: string
}
