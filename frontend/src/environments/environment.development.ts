// Plantilla para `ng serve` (fileReplacement). Para emuladores locales usá ./scripts/local.sh,
// que aplica overlay desde scripts/local/ y restaura este archivo al salir.
export const environment = {
  production: false,
  backendApiUrl: 'http://localhost:3000/api',

  firebaseConfig: {
    apiKey: 'replace-with-development-web-api-key',
    authDomain: 'replace-with-development-auth-domain',
    projectId: 'replace-with-development-project-id',
    storageBucket: 'replace-with-development-storage-bucket',
    messagingSenderId: 'replace-with-development-sender-id',
    appId: 'replace-with-development-app-id',
  },
};
