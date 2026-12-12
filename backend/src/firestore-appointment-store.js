import { randomUUID } from 'node:crypto';

export class FirestoreAppointmentStoreError extends Error {
  constructor(message, code) {
    super(message);
    this.code = code;
  }
}

export class FirestoreAppointmentStore {
  constructor(db) {
    this.db = db;
    this.appointments = db.collection('appointments');
    this.professionals = db.collection('professionals');
    this.specialties = db.collection('specialties');
  }

  createId() {
    return randomUUID();
  }

  createEventId() {
    return randomUUID();
  }

  async listAll() {
    const snapshot = await this.appointments.get();
    return snapshot.docs.map((document) => ({
      id: document.id,
      ...document.data()
    }));
  }

  async listForClinicalAccess(institutionId, patientId, professionalId) {
    const snapshot = await this.appointments
      .where('institutionId', '==', institutionId)
      .where('patientId', '==', patientId)
      .where('professionalId', '==', professionalId)
      .get();
    return this.mapSnapshot(snapshot);
  }

  async findById(id) {
    const document = await this.appointments.doc(id).get();
    return document.exists ? { id: document.id, ...document.data() } : null;
  }

  async listEvents(appointmentId) {
    const snapshot = await this.appointments.doc(appointmentId).collection('events').get();
    return snapshot.docs.map((document) => ({
      id: document.id,
      ...document.data()
    }));
  }

  appointmentCollectionQuery(institutionId, professionalId, date) {
    return this.appointments
      .where('institutionId', '==', institutionId)
      .where('professionalId', '==', professionalId)
      .where('date', '==', date);
  }

  patientCollectionQuery(institutionId, patientId, date) {
    return this.appointments
      .where('institutionId', '==', institutionId)
      .where('patientId', '==', patientId)
      .where('date', '==', date);
  }

  mapSnapshot(snapshot) {
    return snapshot.docs.map((document) => ({ id: document.id, ...document.data() }));
  }

  async saveAtomic({ appointment, event, onBeforeSave }) {
    const appointmentRef = this.appointments.doc(appointment.id);
    const eventRef = appointmentRef.collection('events').doc(event.id);

    let saved = null;

    await this.db.runTransaction(async (transaction) => {
      const appointmentSnap = await transaction.get(appointmentRef);
      const isCreate = !appointmentSnap.exists;

      if (!isCreate) {
        const current = appointmentSnap.data();
        if (current.version !== appointment.version - 1) {
          const error = new Error('El turno fue modificado por otro usuario.');
          error.code = 'VERSION_CONFLICT';
          throw error;
        }
      } else if (appointment.version !== 1) {
        const error = new Error('Turno no encontrado.');
        error.code = 'NOT_FOUND';
        throw error;
      }

      const professionalDocument = await transaction.get(
        this.professionals.doc(appointment.professionalId)
      );
      const specialtyDocument = appointment.specialtyId
        ? await transaction.get(this.specialties.doc(appointment.specialtyId))
        : null;

      const professionalSnap = await transaction.get(
        this.appointmentCollectionQuery(
          appointment.institutionId,
          appointment.professionalId,
          appointment.date
        )
      );

      const patientSnap = await transaction.get(
        this.patientCollectionQuery(
          appointment.institutionId,
          appointment.patientId,
          appointment.date
        )
      );

      await onBeforeSave({
        professionalCandidates: this.mapSnapshot(professionalSnap),
        patientCandidates: this.mapSnapshot(patientSnap),
        professional: professionalDocument.exists
          ? { id: professionalDocument.id, ...professionalDocument.data() }
          : null,
        specialty: specialtyDocument?.exists
          ? { id: specialtyDocument.id, ...specialtyDocument.data() }
          : null
      });

      const { id: _ignored, ...payload } = appointment;
      transaction.set(appointmentRef, payload);
      const { id: _eventId, ...eventPayload } = event;
      transaction.set(eventRef, eventPayload);
      saved = { id: appointment.id, ...payload };
    });

    return saved;
  }
}
