export const environment = {
  production: false,
  appEnv: 'e2e' as const,
  backendApiUrl: 'http://127.0.0.1:3000/api',
  authEmulatorUrl: 'http://127.0.0.1:9099',

  firebaseConfig: {
    apiKey: 'demo-api-key',
    authDomain: 'demo-tup-gestion-integral.firebaseapp.com',
    projectId: 'demo-tup-gestion-integral',
    storageBucket: 'demo-tup-gestion-integral.appspot.com',
    messagingSenderId: '123456789012',
    appId: '1:123456789012:web:e2e000000000000000000',
  },
};
