// Copiá este archivo a environment.ts (environment.ts está en .gitignore).
export const environment = {
  production: true,
  appEnv: 'production' as const,
  backendApiUrl: 'https://tup-gestion-integral.onrender.com/api',
  useAuthEmulator: false,

  firebaseConfig: {
    apiKey: 'replace-with-production-web-api-key',
    authDomain: 'replace-with-production-auth-domain',
    projectId: 'replace-with-production-project-id',
    storageBucket: 'replace-with-production-storage-bucket',
    messagingSenderId: 'replace-with-production-sender-id',
    appId: 'replace-with-production-app-id',
  },
};
