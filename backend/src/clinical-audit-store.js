import { randomUUID } from 'node:crypto';

export class ClinicalAuditStore {
  constructor() { this.events = []; }
  createId() { return randomUUID(); }
  async append(event) {
    const saved = structuredClone({ id: event.id ?? this.createId(), ...event });
    this.events.push(saved);
    return structuredClone(saved);
  }
  async list() { return this.events.map((event) => structuredClone(event)); }
}
