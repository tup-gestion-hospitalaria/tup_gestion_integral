import { getAppEnv } from './app-env.js';
import {
  FirebaseClinicalAttachmentStore,
  SupabaseClinicalAttachmentStore
} from './clinical-attachment-store.js';

export function createClinicalAttachmentStore({
  environment = process.env,
  firebaseBucket,
  supabaseClient
}) {
  if (getAppEnv(environment) !== 'staging') {
    return new FirebaseClinicalAttachmentStore(firebaseBucket);
  }

  const required = [
    'SUPABASE_URL',
    'SUPABASE_SECRET_KEY',
    'SUPABASE_STORAGE_BUCKET'
  ];
  const missing = required.filter((key) => !environment[key]?.trim());
  if (missing.length) {
    throw new Error(`Configuración de Supabase Storage incompleta: ${missing.join(', ')}.`);
  }

  return new SupabaseClinicalAttachmentStore({
    url: environment.SUPABASE_URL,
    secretKey: environment.SUPABASE_SECRET_KEY,
    bucket: environment.SUPABASE_STORAGE_BUCKET,
    client: supabaseClient
  });
}
