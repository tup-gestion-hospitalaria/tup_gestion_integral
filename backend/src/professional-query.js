const DEFAULT_PAGE = 1;
const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 50;
const MAX_QUERY_LENGTH = 100;
const SORT_FIELDS = ['lastName', 'firstName', 'licenseNumber', 'email', 'createdAt'];

export function parseProfessionalListQuery(query) {
  const pageRaw = query.page ?? `${DEFAULT_PAGE}`;
  const limitRaw = query.limit ?? `${DEFAULT_LIMIT}`;

  if (!/^\d+$/.test(pageRaw) || !/^\d+$/.test(limitRaw)) {
    return {
      ok: false,
      status: 400,
      message: 'Los parámetros "page" y "limit" deben ser enteros positivos.'
    };
  }

  const page = Number(pageRaw);
  const limit = Number(limitRaw);

  if (page < 1 || limit < 1) {
    return {
      ok: false,
      status: 400,
      message: 'Los parámetros "page" y "limit" deben ser enteros positivos.'
    };
  }

  if (limit > MAX_LIMIT) {
    return {
      ok: false,
      status: 413,
      message: `El parámetro "limit" no puede superar ${MAX_LIMIT}.`
    };
  }

  const sort = query.sort ?? 'lastName';
  if (!SORT_FIELDS.includes(sort)) {
    return { ok: false, status: 400, message: 'El parámetro "sort" no es válido.' };
  }

  const order = query.order ?? 'asc';
  if (order !== 'asc' && order !== 'desc') {
    return { ok: false, status: 400, message: 'El parámetro "order" debe ser "asc" o "desc".' };
  }

  let active;
  if (query.active !== undefined) {
    if (query.active !== 'true' && query.active !== 'false') {
      return { ok: false, status: 400, message: 'El parámetro "active" debe ser "true" o "false".' };
    }
    active = query.active === 'true';
  }

  let q;
  if (query.q !== undefined) {
    if (typeof query.q !== 'string') {
      return { ok: false, status: 400, message: 'El parámetro "q" debe ser texto.' };
    }
    if (query.q.length > MAX_QUERY_LENGTH) {
      return {
        ok: false,
        status: 400,
        message: `El parámetro "q" no puede superar ${MAX_QUERY_LENGTH} caracteres.`
      };
    }
    q = query.q.trim().toLowerCase();
  }

  let specialtyId;
  if (query.specialtyId !== undefined) {
    if (typeof query.specialtyId !== 'string' || query.specialtyId.trim() === '') {
      return { ok: false, status: 400, message: 'El parámetro "specialtyId" debe ser texto.' };
    }
    specialtyId = query.specialtyId.trim();
  }

  return {
    ok: true,
    value: { page, limit, sort, order, active, q, specialtyId }
  };
}

function compareValues(left, right, order) {
  if (left === right) {
    return 0;
  }

  const result = left < right ? -1 : 1;
  return order === 'desc' ? -result : result;
}

export function filterAndPaginateProfessionals(professionals, query) {
  let items = [...professionals];

  if (query.active !== undefined) {
    items = items.filter((item) => item.active === query.active);
  }

  if (query.specialtyId) {
    items = items.filter((item) => item.specialtyIds?.includes(query.specialtyId));
  }

  if (query.q) {
    items = items.filter((item) => {
      const haystack = [
        item.firstName,
        item.lastName,
        item.licenseNumber,
        item.email,
        item.documentNumber,
        item.cuil
      ]
        .map((value) => String(value ?? '').toLowerCase())
        .join(' ');

      return haystack.includes(query.q);
    });
  }

  items.sort((left, right) => {
    const primary = compareValues(
      String(left[query.sort] ?? '').toLowerCase(),
      String(right[query.sort] ?? '').toLowerCase(),
      query.order
    );

    if (primary !== 0) {
      return primary;
    }

    return compareValues(
      String(left.lastName ?? '').toLowerCase(),
      String(right.lastName ?? '').toLowerCase(),
      'asc'
    );
  });

  const total = items.length;
  const totalPages = total === 0 ? 0 : Math.ceil(total / query.limit);
  const start = (query.page - 1) * query.limit;

  return {
    items: items.slice(start, start + query.limit),
    page: query.page,
    limit: query.limit,
    total,
    totalPages
  };
}