const TIME_PATTERN = /^([01]\d|2[0-3]):([0-5]\d)$/;

export function isValidTimeString(value) {
  return typeof value === 'string' && TIME_PATTERN.test(value);
}

export function timeToMinutes(value) {
  const [hours, minutes] = value.split(':').map(Number);
  return hours * 60 + minutes;
}

export function normalizeScheduleSlot(slot) {
  if (!slot || typeof slot !== 'object' || Array.isArray(slot)) {
    return null;
  }

  if (typeof slot.dayOfWeek !== 'number') {
    return null;
  }

  if (typeof slot.startTime !== 'string' || typeof slot.endTime !== 'string') {
    return null;
  }

  const dayOfWeek = slot.dayOfWeek;
  const startTime = slot.startTime.trim();
  const endTime = slot.endTime.trim();

  if (!Number.isInteger(dayOfWeek) || dayOfWeek < 1 || dayOfWeek > 7) {
    return null;
  }

  if (!isValidTimeString(startTime) || !isValidTimeString(endTime)) {
    return null;
  }

  const startMinutes = timeToMinutes(startTime);
  const endMinutes = timeToMinutes(endTime);

  if (startMinutes >= endMinutes) {
    return null;
  }

  return { dayOfWeek, startTime, endTime, startMinutes, endMinutes };
}

export function normalizeScheduleSlots(slots, { allowEmpty = true } = {}) {
  if (slots === undefined) {
    return { ok: true, value: [] };
  }

  if (!Array.isArray(slots)) {
    return { ok: false, message: 'El horario debe ser un arreglo de franjas.' };
  }

  if (slots.length === 0) {
    return allowEmpty
      ? { ok: true, value: [] }
      : { ok: false, message: 'Debe incluir al menos una franja horaria.' };
  }

  const normalized = [];

  for (const slot of slots) {
    const parsed = normalizeScheduleSlot(slot);
    if (!parsed) {
      return {
        ok: false,
        message:
          'Cada franja debe tener dayOfWeek (1–7), startTime y endTime en formato HH:mm, con inicio anterior al fin.'
      };
    }

    normalized.push(parsed);
  }

  const overlapError = findOverlappingSlots(normalized);
  if (overlapError) {
    return { ok: false, message: overlapError, code: 'SCHEDULE_OVERLAP' };
  }

  return {
    ok: true,
    value: normalized.map(({ dayOfWeek, startTime, endTime }) => ({
      dayOfWeek,
      startTime,
      endTime
    }))
  };
}

export function findOverlappingSlots(slots) {
  const byDay = new Map();

  for (const slot of slots) {
    const daySlots = byDay.get(slot.dayOfWeek) ?? [];
    daySlots.push(slot);
    byDay.set(slot.dayOfWeek, daySlots);
  }

  for (const daySlots of byDay.values()) {
    daySlots.sort((a, b) => a.startMinutes - b.startMinutes);

    for (let index = 1; index < daySlots.length; index += 1) {
      const previous = daySlots[index - 1];
      const current = daySlots[index];

      if (current.startMinutes < previous.endMinutes) {
        return 'Las franjas horarias no pueden solaparse en el mismo día.';
      }
    }
  }

  return null;
}

export function slotFitsWithinOpening(slot, openingHours) {
  const openings = openingHours.filter((item) => item.dayOfWeek === slot.dayOfWeek);

  if (openings.length === 0) {
    return false;
  }

  return openings.some(
    (opening) =>
      slot.startMinutes >= opening.startMinutes && slot.endMinutes <= opening.endMinutes
  );
}

export function validateSlotsWithinOpeningHours(slots, openingHours) {
  const openingResult = normalizeScheduleSlots(openingHours, { allowEmpty: true });
  if (!openingResult.ok) {
    return openingResult;
  }

  const parsedOpenings = openingHours
    .map((slot) => normalizeScheduleSlot(slot))
    .filter(Boolean);

  const slotResult = normalizeScheduleSlots(slots, { allowEmpty: true });
  if (!slotResult.ok) {
    return slotResult;
  }

  const parsedSlots = slots
    .map((slot) => normalizeScheduleSlot(slot))
    .filter(Boolean);

  for (const slot of parsedSlots) {
    if (!slotFitsWithinOpening(slot, parsedOpenings)) {
      return {
        ok: false,
        message: 'Cada franja debe caer dentro del horario de apertura de la institución.',
        code: 'OUTSIDE_INSTITUTION_HOURS'
      };
    }
  }

  return { ok: true, value: slotResult.value };
}

export function allSlotsFitWithinOpeningHours(slots, openingHours) {
  const parsedOpenings = openingHours
    .map((slot) => normalizeScheduleSlot(slot))
    .filter(Boolean);

  const parsedSlots = slots
    .map((slot) => normalizeScheduleSlot(slot))
    .filter(Boolean);

  for (const slot of parsedSlots) {
    if (!slotFitsWithinOpening(slot, parsedOpenings)) {
      return false;
    }
  }

  return true;
}