import { CREDENTIALS, E2E_HEALTHSITE, expect, loginWithEmail, test } from './fixtures';

test.describe('flujos críticos GI (navegador)', () => {
  test('admin inicia sesión y ve pacientes sembrados', async ({ page }) => {
    await loginWithEmail(page, CREDENTIALS.admin.email, CREDENTIALS.admin.password);
    await expect(page).toHaveURL(/\/items/);
    await expect(page.getByRole('button', { name: 'Nuevo paciente' })).toBeVisible();
    await expect(page.getByText('Ana Perez', { exact: true })).toBeVisible();
  });

  test('agenda pagina la semana completa y aplica el filtro de estado sin duplicados', async ({
    page,
  }, testInfo) => {
    await loginWithEmail(page, CREDENTIALS.admin.email, CREDENTIALS.admin.password);

    const dayResponsePromise = page.waitForResponse(isFirstAppointmentsPage);
    await page.goto('/turnos');
    const dayPage = await dayResponsePromise.then((response) => response.json());
    await expect(page.locator('.appointment-card')).toHaveCount(dayPage.total);

    const confirmedResponsePromise = page.waitForResponse(
      (response) =>
        isFirstAppointmentsPage(response) &&
        new URL(response.url()).searchParams.get('status') === 'confirmed',
    );
    await page.getByRole('combobox', { name: 'Estado' }).click();
    await page.getByRole('option', { name: 'Confirmado' }).click();
    const confirmedPage = await confirmedResponsePromise.then((response) => response.json());
    await expect(page.locator('.appointment-card')).toHaveCount(confirmedPage.total);
    expect(await page.locator('.appointment-card:not([data-status="confirmed"])').count()).toBe(0);

    const absentResponsePromise = page.waitForResponse(
      (response) =>
        isFirstAppointmentsPage(response) &&
        new URL(response.url()).searchParams.get('status') === 'absent',
    );
    await page.getByRole('combobox', { name: 'Estado' }).click();
    await page.getByRole('option', { name: 'Ausente' }).click();
    const absentPage = await absentResponsePromise.then((response) => response.json());
    expect(absentPage.total).toBe(0);
    await expect(page.locator('.appointment-card')).toHaveCount(0);
    await expect(page.getByText('No hay turnos en este período.')).toBeVisible();

    const confirmedAgainResponsePromise = page.waitForResponse(
      (response) =>
        isFirstAppointmentsPage(response) &&
        new URL(response.url()).searchParams.get('status') === 'confirmed',
    );
    await page.getByRole('combobox', { name: 'Estado' }).click();
    await page.getByRole('option', { name: 'Confirmado' }).click();
    await confirmedAgainResponsePromise;

    const weekResponsePromise = page.waitForResponse(
      (response) =>
        isFirstAppointmentsPage(response) &&
        new URL(response.url()).searchParams.get('status') === 'confirmed',
    );
    await page.getByRole('button', { name: 'Semana' }).click();
    const weekPage = await weekResponsePromise.then((response) => response.json());
    expect(weekPage.total).toBeGreaterThan(50);
    await expect(page.locator('.appointment-card')).toHaveCount(weekPage.total);

    const hrefs = await page
      .locator('.appointment-card')
      .evaluateAll((cards) => cards.map((card) => card.getAttribute('href')));
    expect(new Set(hrefs).size).toBe(hrefs.length);
    await page.screenshot({ path: testInfo.outputPath('agenda-week.png'), fullPage: true });

    await page.setViewportSize({ width: 390, height: 844 });
    const mobileOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
    );
    expect(mobileOverflow).toBe(false);
    await page.screenshot({ path: testInfo.outputPath('agenda-week-mobile.png'), fullPage: true });
  });

  test('agenda informa el error de API y no conserva resultados obsoletos', async ({ page }) => {
    await loginWithEmail(page, CREDENTIALS.admin.email, CREDENTIALS.admin.password);
    await page.goto('/turnos');
    await expect(page.locator('.appointment-card').first()).toBeVisible();

    await page.route(
      '**/api/v1/appointments?**',
      (route) => route.fulfill({ status: 500, contentType: 'application/json', body: '{}' }),
      { times: 1 },
    );
    await page.locator('input[type="date"]').fill('2026-12-16');

    await expect(page.getByText('No se pudieron cargar los turnos.')).toBeVisible();
    await expect(page.locator('.appointment-card')).toHaveCount(0);
  });

  test('agenda combina especialidad y profesional, muestra vacío y luego recupera resultados', async ({
    page,
  }) => {
    await loginWithEmail(page, CREDENTIALS.admin.email, CREDENTIALS.admin.password);
    await page.goto('/turnos');
    await expect(page.locator('.appointment-card').first()).toBeVisible();

    const specialtyResponse = page.waitForResponse((response) =>
      isAppointmentsResponseWith(response, 'specialtyId', 'spec-seed-pediatria'),
    );
    await page.getByRole('combobox', { name: 'Especialidad' }).click();
    await page.getByRole('option', { name: 'Pediatría' }).click();
    const specialtyPage = await specialtyResponse.then((response) => response.json());
    expect(specialtyPage.total).toBeGreaterThan(0);
    await expect(page.locator('.appointment-card')).toHaveCount(specialtyPage.total);

    const professionalResponse = page.waitForResponse((response) =>
      isAppointmentsResponseWith(response, 'professionalId', 'pro-seed-4'),
    );
    await page.getByRole('combobox', { name: 'Profesional' }).click();
    await page.getByRole('option', { name: 'Núñez, Pablo' }).click();
    const professionalPage = await professionalResponse.then((response) => response.json());
    expect(
      professionalPage.items.every(
        (item: { professionalId: string }) => item.professionalId === 'pro-seed-4',
      ),
    ).toBe(true);
    await expect(page.locator('.appointment-card')).toHaveCount(professionalPage.total);

    const emptyResponse = page.waitForResponse(
      (response) =>
        isAppointmentsResponseWith(response, 'professionalId', 'pro-seed-4') &&
        new URL(response.url()).searchParams.get('status') === 'absent',
    );
    await page.getByRole('combobox', { name: 'Estado' }).click();
    await page.getByRole('option', { name: 'Ausente' }).click();
    expect((await emptyResponse.then((response) => response.json())).total).toBe(0);
    await expect(page.getByText('No hay turnos en este período.')).toBeVisible();

    const recoveredResponse = page.waitForResponse((response) =>
      isAppointmentsResponseWith(response, 'professionalId', 'pro-seed-4'),
    );
    await page.getByRole('combobox', { name: 'Estado' }).click();
    await page.getByRole('option', { name: 'Todos', exact: true }).click();
    const recoveredPage = await recoveredResponse.then((response) => response.json());
    expect(recoveredPage.total).toBeGreaterThan(0);
    await expect(page.locator('.appointment-card')).toHaveCount(recoveredPage.total);
  });

  test('búsqueda pagina más de 50 profesionales y recupera filtros manuales sin resultados', async ({
    page,
  }) => {
    await loginWithEmail(
      page,
      CREDENTIALS.administrative.email,
      CREDENTIALS.administrative.password,
    );

    let requestedSecondProfessionalPage = false;
    page.on('request', (request) => {
      const url = new URL(request.url());
      if (
        /\/api\/(v1\/)?professionals$/.test(url.pathname) &&
        url.searchParams.get('page') === '2'
      ) {
        requestedSecondProfessionalPage = true;
      }
    });

    await page.goto('/turnos/buscar?patientId=patient-1&professionalId=pro-seed-60');
    await expect(page.getByText(/Medico60 Seed/).first()).toBeVisible({ timeout: 30_000 });
    expect(requestedSecondProfessionalPage).toBe(true);
    const preselectedNames = await page.locator('.matrix-table .pro-name').allTextContents();
    expect(preselectedNames.length).toBeGreaterThan(0);
    expect(preselectedNames.every((name) => name.includes('Medico60 Seed'))).toBe(true);

    const noMatchResponse = page.waitForResponse((response) =>
      isProfessionalsResponseWith(response, 'q', 'NoExiste'),
    );
    await page.getByRole('textbox', { name: 'Buscar' }).fill('NoExiste');
    expect((await noMatchResponse.then((response) => response.json())).total).toBe(0);
    await expect(page.getByText(/No hay días con turnos libres en el período/)).toBeVisible();

    const recoveredResponse = page.waitForResponse((response) =>
      isProfessionalsResponseWith(response, 'q', 'Medico60'),
    );
    await page.getByRole('textbox', { name: 'Buscar' }).fill('Medico60');
    expect((await recoveredResponse.then((response) => response.json())).total).toBe(1);
    await expect(page.getByText(/Medico60 Seed/).first()).toBeVisible();

    const specialtyResponse = page.waitForResponse((response) =>
      isProfessionalsResponseWith(response, 'specialtyId', 'spec-seed-pediatria'),
    );
    await page.getByRole('textbox', { name: 'Buscar' }).fill('');
    await page.getByRole('combobox', { name: 'Especialidad' }).click();
    await page.getByRole('option', { name: 'Pediatría' }).click();
    const specialtyPage = await specialtyResponse.then((response) => response.json());
    expect(specialtyPage.total).toBeGreaterThan(0);
    await expect(page.locator('.matrix-table tbody tr').first()).toBeVisible();
  });

  test('reserva un horario libre y envía la hora mostrada en la columna', async ({
    page,
  }, testInfo) => {
    await loginWithEmail(
      page,
      CREDENTIALS.administrative.email,
      CREDENTIALS.administrative.password,
    );
    await page.goto('/turnos/buscar?patientId=patient-1');
    await expect(page.getByRole('heading', { name: 'Buscar turno' })).toBeVisible();

    const freeButton = page.getByRole('button', { name: 'Libre' }).first();
    await expect(freeButton).toBeVisible({ timeout: 30_000 });
    const cellIndex = await freeButton.evaluate((button) => button.parentElement?.cellIndex ?? -1);
    expect(cellIndex).toBeGreaterThan(0);
    const displayedTime = (
      await page.locator('.matrix-table thead th').nth(cellIndex).innerText()
    ).trim();

    await freeButton.click();
    await expect(page.locator('.confirm-summary')).toContainText(displayedTime);
    await page.screenshot({ path: testInfo.outputPath('slot-selected.png'), fullPage: true });

    const createResponsePromise = page.waitForResponse(
      (response) =>
        response.request().method() === 'POST' &&
        /^\/api\/(v1\/)?appointments$/.test(new URL(response.url()).pathname),
    );
    await page.getByRole('button', { name: 'Confirmar turno' }).click();
    const createResponse = await createResponsePromise;
    expect(createResponse.status(), await createResponse.text()).toBe(201);

    const payload = createResponse.request().postDataJSON();
    const localTime = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'America/Argentina/Buenos_Aires',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(new Date(payload.startsAt));
    expect(localTime).toBe(displayedTime);
    await expect(page).toHaveURL(/\/turnos\/[^/]+$/);
    await expect(page.getByRole('heading', { name: 'Detalle del turno' })).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath('appointment-created.png'), fullPage: true });
  });

  test('navegación prolongada y recarga mantienen acotadas las consultas de perfil', async ({
    page,
  }) => {
    let profileRequests = 0;
    page.on('request', (request) => {
      if (new URL(request.url()).pathname.endsWith('/users/me')) profileRequests += 1;
    });

    await loginWithEmail(page, CREDENTIALS.admin.email, CREDENTIALS.admin.password);
    const profileRequestsAfterLogin = profileRequests;
    const destinations = [
      ['Bandeja de derivaciones', /\/derivaciones$/],
      ['Derivaciones', /\/centros-derivacion$/],
      ['Turnos', /\/turnos$/],
      ['Profesionales', /\/profesionales$/],
      ['Pacientes', /\/items$/],
    ] as const;

    for (let iteration = 0; iteration < 2; iteration += 1) {
      for (const [linkName, expectedUrl] of destinations) {
        await page.getByRole('link', { name: linkName, exact: true }).click();
        await expect(page).toHaveURL(expectedUrl);
      }
    }

    expect(profileRequests - profileRequestsAfterLogin).toBeLessThanOrEqual(2);
    expect(page.url()).not.toContain('/cuenta-estado');

    const beforeReload = profileRequests;
    await page.reload();
    await expect(page).toHaveURL(/\/items$/);
    await expect(page.getByRole('button', { name: 'Nuevo paciente' })).toBeVisible();
    expect(profileRequests - beforeReload).toBe(1);
  });

  test('HTTP 429 muestra indisponibilidad temporal y respeta Retry-After', async ({ page }) => {
    await loginWithEmail(page, CREDENTIALS.admin.email, CREDENTIALS.admin.password);
    let blockedProfileRequests = 0;
    await page.route('**/api/users/me', async (route) => {
      blockedProfileRequests += 1;
      await route.fulfill({
        status: 429,
        headers: { 'Retry-After': '60' },
        contentType: 'application/json',
        body: JSON.stringify({ message: 'Too many requests' }),
      });
    });

    await page.waitForTimeout(5_100);
    await page.getByRole('link', { name: 'Turnos', exact: true }).click();
    await expect(page).toHaveURL(/\/turnos/);
    await expect(page.getByRole('heading', { name: 'No se pudo verificar la cuenta' })).toHaveCount(
      0,
    );
    await expect(page.getByText('Cuenta pendiente de aprobación')).toHaveCount(0);
    expect(blockedProfileRequests).toBe(1);
  });

  test('cierre e inicio de sesión invalidan el perfil anterior', async ({ page }) => {
    await loginWithEmail(page, CREDENTIALS.admin.email, CREDENTIALS.admin.password);
    await page.getByRole('button', { name: 'Cerrar sesión' }).click();
    await page.locator('.confirm-dialog').getByRole('button', { name: 'Cerrar sesión' }).click();
    await expect(page).toHaveURL(/\/login/);

    await loginWithEmail(page, CREDENTIALS.professional.email, CREDENTIALS.professional.password);
    await expect(page.getByRole('link', { name: 'Usuarios' })).toHaveCount(0);
  });

  test('visitante anónimo no accede al listado', async ({ page }) => {
    await page.goto('/items');
    await expect(page).toHaveURL(/\/login/);
  });

  test('user legado conserva lectura pero no permanece en alta de paciente', async ({ page }) => {
    await loginWithEmail(page, CREDENTIALS.legacyUser.email, CREDENTIALS.legacyUser.password);
    await page.goto('/items/nuevo');
    await expect(page).not.toHaveURL(/\/items\/nuevo/);
  });

  test('admin rechaza alta inválida y registra paciente válido', async ({ page }) => {
    const uniqueDoc = `${Date.now()}`.slice(-8);
    let createRequests = 0;
    page.on('request', (request) => {
      const path = new URL(request.url()).pathname;
      if (request.method() === 'POST' && /^\/api\/(v1\/)?patients$/.test(path)) {
        createRequests += 1;
      }
    });

    await loginWithEmail(page, CREDENTIALS.admin.email, CREDENTIALS.admin.password);
    await page.goto('/items/nuevo');
    await expect(page.locator('#fullName')).toBeVisible({ timeout: 20_000 });

    await page.locator('#fullName').fill('E2E');
    await page.locator('#lastName').fill('Paciente');
    await page.locator('#documentNumber').fill(uniqueDoc);
    const future = new Date();
    future.setFullYear(future.getFullYear() + 2);
    const dd = String(future.getDate()).padStart(2, '0');
    const mm = String(future.getMonth() + 1).padStart(2, '0');
    const yyyy = String(future.getFullYear());
    await page.locator('#birthDate').fill(`${dd}-${mm}-${yyyy}`);
    await page.locator('#email').fill(`e2e-${uniqueDoc}@example.test`);
    await page.locator('#city').fill('La Plata');
    await page.locator('#country').fill('Argentina');
    await page.getByRole('button', { name: 'Dar de alta' }).click();
    await expect(page).toHaveURL(/\/items\/nuevo/);
    expect(createRequests).toBe(0);

    await page.locator('#birthDate').fill('10-05-1995');
    await page.locator('#insuranceName').fill('OSDE');
    await page.locator('#affiliateNumber').fill('998877');
    await page.getByRole('button', { name: 'Dar de alta' }).click();
    await expect(page).toHaveURL(/\/items/);
    await expect(page.getByText('E2E Paciente', { exact: true })).toBeVisible();
    expect(createRequests).toBe(1);
  });

  test('usuario crea derivación y admin la acepta', async ({ page, browser }) => {
    const healthsite = {
      ...E2E_HEALTHSITE,
      id: `e2e-hs-${Date.now()}`,
    };
    await page.route('**/api/v1/healthsites', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([healthsite]),
      });
    });

    let createRequests = 0;
    page.on('request', (request) => {
      const path = new URL(request.url()).pathname;
      if (request.method() === 'POST' && /^\/api\/v1\/referrals$/.test(path)) {
        createRequests += 1;
      }
    });

    await loginWithEmail(page, CREDENTIALS.professional.email, CREDENTIALS.professional.password);
    await page.goto('/pacientes/patient-2');
    await expect(page.locator('.ficha-bar')).toBeVisible({ timeout: 20_000 });
    await page.getByRole('button', { name: 'Derivar' }).click();
    await expect(page).toHaveURL(/\/pacientes\/patient-2\/derivar/);

    await page.getByLabel('Centro de derivación').selectOption(`external:${healthsite.id}`);
    await page.getByLabel('Profesional solicitante').selectOption({ index: 1 });
    await page.locator('#reason').fill('ab');
    await page.getByRole('button', { name: 'Crear derivación' }).click();
    await expect(page).toHaveURL(/\/derivar/);
    expect(createRequests).toBe(0);

    await page.locator('#reason').fill('Evaluación cardiológica de rutina para E2E');
    await page.getByRole('button', { name: 'Crear derivación' }).dblclick();
    await expect(page).toHaveURL(/\/derivaciones\//);
    await expect(page.getByRole('button', { name: 'Aceptar' })).toHaveCount(0);
    expect(createRequests).toBe(1);

    await page.getByRole('button', { name: 'Enviar' }).click();
    await expect(page.locator('.status-pill[data-status="submitted"]')).toBeVisible();

    const detailUrl = page.url();
    const adminContext = await browser.newContext();
    const adminPage = await adminContext.newPage();
    await stubHealthsitesOn(adminPage, healthsite);
    await loginWithEmail(adminPage, CREDENTIALS.admin.email, CREDENTIALS.admin.password);
    await adminPage.goto(detailUrl);
    await adminPage.getByRole('button', { name: 'Aceptar' }).click();
    await expect(adminPage.locator('.status-pill[data-status="accepted"]')).toBeVisible();
    await adminContext.close();
  });

  test('registro nuevo lleva a cuenta pendiente', async ({ page }) => {
    const suffix = Date.now();
    await page.goto('/login');
    await page.locator('button.register-button').click();
    await expect(page.locator('.register-form')).toBeVisible();
    await page.locator('#register-display-name').fill('Pendiente E2E');
    await page.locator('#register-photo').fill('https://example.test/avatar.png');
    await page.locator('#register-email').fill(`pending-${suffix}@example.test`);
    await page.locator('#register-password').fill('Pending1234!');
    await page.locator('#register-confirm-password').fill('Pending1234!');
    await page.locator('.register-form button[type="submit"]').click();
    await expect(page).toHaveURL(/\/cuenta-estado/, { timeout: 15_000 });
    await page.goto('/items');
    await expect(page).toHaveURL(/\/cuenta-estado/);
  });

  test('filtra centros de derivación por texto y ciudad', async ({ page }) => {
    await page.route('**/api/v1/healthsites', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([
          E2E_HEALTHSITE,
          {
            ...E2E_HEALTHSITE,
            id: 'e2e-healthsite-2',
            name: 'Clínica Berisso',
            city: 'Berisso',
            address: 'Avenida 9 200',
            type: 'clinic',
          },
        ]),
      });
    });
    await loginWithEmail(page, CREDENTIALS.admin.email, CREDENTIALS.admin.password);
    await page.goto('/centros-derivacion');
    await expect(page.locator('.healthsite-card')).toHaveCount(2);

    await page.locator('.search-field input').fill('Berisso');
    await expect(page.locator('.healthsite-card')).toHaveCount(1);
    await expect(page.getByText('Clínica Berisso', { exact: true })).toBeVisible();
  });

  test('admin crea, edita y desactiva un centro interno', async ({ page }) => {
    const suffix = Date.now();
    const originalName = `Centro interno E2E ${suffix}`;
    const editedName = `Centro interno editado ${suffix}`;

    await loginWithEmail(page, CREDENTIALS.admin.email, CREDENTIALS.admin.password);
    await page.goto('/centros-derivacion');
    await page.getByLabel('Nombre').fill(originalName);
    await page.getByLabel('Dirección').fill('Calle interna 123');
    await page.getByRole('textbox', { name: 'Ciudad' }).fill('La Plata');
    await page.getByLabel('Teléfono').fill('2215550101');
    await page.getByLabel('Correo').fill(`centro-${suffix}@example.test`);
    await page.getByLabel('Servicios disponibles').fill('Cardiología, Diagnóstico');
    const createResponsePromise = page.waitForResponse(
      (response) => response.request().method() === 'POST' && response.url().endsWith('/centers'),
    );
    await page.getByRole('button', { name: 'Guardar centro' }).click();
    const createResponse = await createResponsePromise;
    expect(createResponse.status(), await createResponse.text()).toBe(201);

    const card = page.locator('.internal-card').filter({ hasText: originalName });
    await expect(card).toBeVisible();
    await expect(card).toContainText('Cardiología, Diagnóstico');
    await card.getByRole('button', { name: 'Editar' }).click();
    await page.getByLabel('Nombre').fill(editedName);
    await page.getByRole('button', { name: 'Guardar centro' }).click();

    const editedCard = page.locator('.internal-card').filter({ hasText: editedName });
    await expect(editedCard).toBeVisible();
    await editedCard.getByRole('button', { name: 'Desactivar' }).click();
    await page.locator('.confirm-dialog').getByRole('button', { name: 'Desactivar' }).click();
    await expect(editedCard).toHaveCount(0);
  });

  test('profesional edita y elimina un borrador de derivación', async ({ page }) => {
    await loginWithEmail(page, CREDENTIALS.professional.email, CREDENTIALS.professional.password);
    await page.goto('/pacientes/patient-4/derivar');
    await page.getByLabel('Centro de derivación').selectOption(`external:${E2E_HEALTHSITE.id}`);
    await page.getByLabel('Profesional solicitante').selectOption({ index: 1 });
    await page.locator('#reason').fill('Motivo inicial de derivación E2E');
    await page.getByRole('button', { name: 'Crear derivación' }).click();
    await expect(page).toHaveURL(/\/derivaciones\/[^/]+$/);

    await page.getByRole('link', { name: 'Editar' }).click();
    await expect(page).toHaveURL(/\/editar$/);
    await page.locator('#reason').fill('Motivo actualizado de derivación E2E');
    await page.getByRole('button', { name: 'Guardar cambios' }).click();
    await expect(
      page.getByText('Motivo actualizado de derivación E2E', { exact: true }),
    ).toBeVisible();
    await expect(page.locator('.timeline li')).toHaveCount(2);

    await page.getByRole('button', { name: 'Eliminar' }).click();
    await page.locator('.confirm-dialog').getByRole('button', { name: 'Eliminar' }).click();
    await expect(page).toHaveURL(/\/derivaciones$/);
  });

  test('admin da de baja y restaura un paciente desde el listado', async ({ page }) => {
    await loginWithEmail(page, CREDENTIALS.admin.email, CREDENTIALS.admin.password);
    await page.goto('/pacientes/patient-5');
    await expect(page.getByRole('button', { name: 'Dar de baja' })).toBeVisible();
    await page.getByRole('button', { name: 'Dar de baja' }).click();
    await page.getByRole('button', { name: 'Confirmar baja' }).click();
    await expect(page).toHaveURL(/\/items$/);
    await page.getByRole('combobox', { name: 'Estado' }).click();
    const inactiveResponsePromise = page.waitForResponse(
      (response) =>
        response.url().includes('/patients?') && response.url().includes('active=false'),
    );
    await page.getByRole('option', { name: 'Inactivos' }).click();
    const inactiveResponse = await inactiveResponsePromise;
    const inactivePage = await inactiveResponse.json();
    expect(inactivePage.items, JSON.stringify(inactivePage)).toEqual(
      expect.arrayContaining([expect.objectContaining({ id: 'patient-5', active: false })]),
    );
    const patientCard = page.locator('.patient-card').filter({
      has: page.getByRole('button', { name: 'Restaurar paciente' }),
    });
    await expect(patientCard).toBeVisible();

    await patientCard.getByRole('button', { name: 'Restaurar paciente' }).click();
    await page.getByRole('button', { name: 'Restaurar paciente' }).last().click();
    await expect(patientCard).toHaveCount(0);
  });

  test('registro sin photoURL completa el alta', async ({ page }) => {
    const suffix = Date.now();
    await page.goto('/login');
    await page.locator('button.register-button').click();
    await expect(page.locator('.register-form')).toBeVisible();
    await page.locator('#register-display-name').fill('Sin foto E2E');
    await expect(page.locator('#register-photo')).toHaveValue('');
    await page.locator('#register-email').fill(`without-photo-${suffix}@example.test`);
    await page.locator('#register-password').fill('WithoutPhoto1234!');
    await page.locator('#register-confirm-password').fill('WithoutPhoto1234!');
    await page.locator('.register-form button[type="submit"]').click();

    await expect(page).toHaveURL(/\/cuenta-estado/, { timeout: 15_000 });
    await page.goto('/items');
    await expect(page).toHaveURL(/\/cuenta-estado/);
  });
});

async function stubHealthsitesOn(
  page: import('@playwright/test').Page,
  healthsite = E2E_HEALTHSITE,
) {
  await page.route('**/api/v1/healthsites', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify([healthsite]),
    });
  });
}

function isFirstAppointmentsPage(response: import('@playwright/test').Response): boolean {
  const url = new URL(response.url());
  return (
    response.request().method() === 'GET' &&
    /^\/api\/(v1\/)?appointments$/.test(url.pathname) &&
    (url.searchParams.get('page') ?? '1') === '1'
  );
}

function isAppointmentsResponseWith(
  response: import('@playwright/test').Response,
  parameter: string,
  value: string,
): boolean {
  return (
    isFirstAppointmentsPage(response) &&
    new URL(response.url()).searchParams.get(parameter) === value
  );
}

function isProfessionalsResponseWith(
  response: import('@playwright/test').Response,
  parameter: string,
  value: string,
): boolean {
  const url = new URL(response.url());
  return (
    response.request().method() === 'GET' &&
    /^\/api\/(v1\/)?professionals$/.test(url.pathname) &&
    url.searchParams.get(parameter) === value
  );
}
