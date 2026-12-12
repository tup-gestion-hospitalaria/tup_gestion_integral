import { randomUUID } from 'node:crypto';

export class AppointmentStoreError extends Error {
  constructor(message, code) {
    super(message);
    this.code = code;
  }
}

export class AppointmentStore {
  constructor() {
    this.appointments = new Map();
    this.events = new Map();
    this.#tail = Promise.resolve();
  }

  #tail;

  async runExclusive(operation) {
    const run = this.#tail.then(() => operation());
    this.#tail = run.catch(() => {});
    return run;
  }

  createId() {
    return randomUUID();
  }

  createEventId() {
    return randomUUID();
  }

  async listAll() {
    return [...this.appointments.values()].map((item) => structuredClone(item));
  }

  async listForClinicalAccess(institutionId, patientId, professionalId) {
    return (await this.listAll()).filter(
      (item) =>
        item.institutionId === institutionId &&
        item.patientId === patientId &&
        item.professionalId === professionalId
    );
  }

  async findById(id) {
    const appointment = this.appointments.get(id);
    return appointment ? structuredClone(appointment) : null;
  }

  async listEvents(appointmentId) {
    const events = this.events.get(appointmentId) ?? [];
    return events.map((event) => structuredClone(event));
  }

  async queryByProfessionalDate(institutionId, professionalId, date) {
    return (await this.listAll()).filter(
      (item) =>
        item.institutionId === institutionId &&
        item.professionalId === professionalId &&
        item.date === date
    );
  }

  async queryByPatientDate(institutionId, patientId, date) {
    return (await this.listAll()).filter(
      (item) =>
        item.institutionId === institutionId &&
        item.patientId === patientId &&
        item.date === date
    );
  }

  async saveAtomic({ appointment, event, onBeforeSave }) {
    return this.runExclusive(async () => {
      const existing = this.appointments.get(appointment.id);
      if (existing) {
        if (existing.version !== appointment.version - 1) {
          throw new AppointmentStoreError(
            'El turno fue modificado por otro usuario.',
            'VERSION_CONFLICT'
          );
        }
      } else if (appointment.version !== 1) {
        throw new AppointmentStoreError('Turno no encontrado.', 'NOT_FOUND');
      }

      await onBeforeSave({
        professionalCandidates: await this.queryByProfessionalDate(
          appointment.institutionId,
          appointment.professionalId,
          appointment.date
        ),
        patientCandidates: await this.queryByPatientDate(
          appointment.institutionId,
          appointment.patientId,
          appointment.date
        ),
        professional: null,
        specialty: null
      });

      const { id: _ignored, ...payload } = appointment;
      this.appointments.set(appointment.id, structuredClone({ id: appointment.id, ...payload }));

      const events = this.events.get(appointment.id) ?? [];
      events.push(structuredClone(event));
      this.events.set(appointment.id, events);

      return structuredClone(this.appointments.get(appointment.id));
    });
  }
}
