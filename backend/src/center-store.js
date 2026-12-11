export class CenterStoreError extends Error {
  constructor(message, code) {
    super(message);
    this.code = code;
  }
}

export class CenterStore {
  constructor(initialCenters = []) {
    this.centers = structuredClone(initialCenters);
  }

  async listAll() {
    return structuredClone(this.centers);
  }

  async findById(id) {
    const center = this.centers.find((item) => item.id === id);
    return center ? structuredClone(center) : null;
  }

  async insert(id, data) {
    const center = { id, ...data };
    this.centers.push(center);
    return structuredClone(center);
  }

  async save(id, data) {
    const index = this.centers.findIndex((item) => item.id === id);
    if (index === -1) {
      return null;
    }

    const center = { id, ...data };
    this.centers[index] = center;
    return structuredClone(center);
  }
}
