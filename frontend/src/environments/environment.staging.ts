// Contrato seguro para CI. El workflow de deploy reemplaza este archivo con los
// valores del proyecto Firebase staging antes de compilar.
export const environment = {
  production: true,
  appEnv: 'staging' as const,
  backendApiUrl: 'https://gestion-hospitalaria-api-staging.onrender.com/api',
  useAuthEmulator: false,

  firebaseConfig: {
    apiKey: 'replace-with-staging-web-api-key',
    authDomain: 'tup-gestion-integral-staging.firebaseapp.com',
    projectId: 'tup-gestion-integral-staging',
    storageBucket: 'tup-gestion-integral-staging.firebasestorage.app',
    messagingSenderId: 'replace-with-staging-sender-id',
    appId: 'replace-with-staging-app-id',
  },
};
