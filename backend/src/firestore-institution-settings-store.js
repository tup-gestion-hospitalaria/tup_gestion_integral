import { FieldValue } from 'firebase-admin/firestore';

import { createDefaultInstitutionSettings } from './institution-settings-schema.js';

const INSTITUTION_DOC_ID = 'default';

function serializeTimestamp(value) {
  return typeof value?.toDate === 'function'
    ? value.toDate().toISOString()
    : (value ?? null);
}

function toInstitutionSettings(docId, data) {
  return {
    id: docId,
    name: data.name ?? '',
    address: data.address ?? '',
    phone: data.phone ?? '',
    email: data.email ?? '',
    schedule: data.schedule ?? createDefaultInstitutionSettings().schedule,
    configured: Boolean(data.configured ?? true),
    updatedAt: serializeTimestamp(data.updatedAt),
    updatedBy: data.updatedBy ?? null
  };
}

export class FirestoreInstitutionSettingsStore {
  constructor(db) {
    this.docRef = db.collection('institutionSettings').doc(INSTITUTION_DOC_ID);
  }

  async get() {
    const doc = await this.docRef.get();
    if (!doc.exists) {
      return createDefaultInstitutionSettings();
    }
    return toInstitutionSettings(doc.id, doc.data());
  }

  async save(data, updatedBy = null) {
    await this.docRef.set({
      ...data,
      configured: true,
      updatedAt: FieldValue.serverTimestamp(),
      updatedBy
    });
    const saved = await this.docRef.get();
    return toInstitutionSettings(saved.id, saved.data());
  }
}
