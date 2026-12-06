// Build de staging (GI-19): misma API y Firebase que producción hasta existir un stack aislado.
export const environment = {
  production: true,
  appEnv: 'staging' as const,
  backendApiUrl: 'https://tup-gestion-integral.onrender.com/api',
  useAuthEmulator: false,

  firebaseConfig: {
    apiKey: 'AIzaSyCafv5Un8ifToHe5-I40LM7KG-e9yReRB0',
    authDomain: 'tup-gestion-integral.firebaseapp.com',
    projectId: 'tup-gestion-integral',
    storageBucket: 'tup-gestion-integral.firebasestorage.app',
    messagingSenderId: '579474454979',
    appId: '1:579474454979:web:7314883f287536111c6576',
  },
};
