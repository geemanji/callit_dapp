// Vite maps these Expo references in the shared wallet modules at build time.
declare namespace NodeJS {
  interface ProcessEnv {
    EXPO_PUBLIC_STELLAR_NETWORK?: string;
    EXPO_PUBLIC_STELLAR_CONTRACT_ID?: string;
    EXPO_PUBLIC_STELLAR_RPC_URL?: string;
    EXPO_PUBLIC_STELLAR_VERIFIER_ID?: string;
    EXPO_PUBLIC_STELLAR_ACCOUNT_WASM_HASH?: string;
  }
}
