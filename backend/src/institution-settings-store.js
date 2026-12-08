import { createDefaultInstitutionSettings } from './institution-settings-schema.js';

export class InstitutionSettingsStore {
  constructor(initialSettings = null) {
    this.settings = initialSettings
      ? structuredClone({
          id: 'default',
          configured: true,
          ...initialSettings
        })
      : createDefaultInstitutionSettings();
  }

  async get() {
    return structuredClone(this.settings);
  }

  async save(data, updatedBy = null) {
    this.settings = structuredClone({
      id: 'default',
      ...data,
      configured: true,
      updatedAt: new Date().toISOString(),
      updatedBy
    });
    return structuredClone(this.settings);
  }
}
