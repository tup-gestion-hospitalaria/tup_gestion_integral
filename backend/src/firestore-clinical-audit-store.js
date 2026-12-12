import { randomUUID } from 'node:crypto';

export class FirestoreClinicalAuditStore {
  constructor(db) { this.events = db.collection('clinicalAccessAudit'); }
  createId() { return randomUUID(); }
  async append(event) {
    const saved = { id: event.id ?? this.createId(), ...event };
    const { id, ...payload } = saved;
    await this.events.doc(id).create(payload);
    return saved;
  }
}
