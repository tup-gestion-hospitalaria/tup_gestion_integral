export class InstitutionStore {
  constructor(initialInstitutions = []) {
    this.institutions = structuredClone(initialInstitutions);
  }

  async findById(id) {
    const institution = this.institutions.find((item) => item.id === id);
    return institution ? structuredClone(institution) : null;
  }

  async save(id, data) {
    const index = this.institutions.findIndex((item) => item.id === id);
    if (index === -1) {
      return null;
    }

    const institution = { id, ...data };
    this.institutions[index] = institution;
    return structuredClone(institution);
  }
}
