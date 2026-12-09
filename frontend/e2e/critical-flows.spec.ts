import { CREDENTIALS, E2E_HEALTHSITE, expect, loginWithEmail, test } from './fixtures';

test.describe('flujos críticos GI (navegador)', () => {
  test('admin inicia sesión y ve pacientes sembrados', async ({ page }) => {
    await loginWithEmail(page, CREDENTIALS.admin.email, CREDENTIALS.admin.password);
    await expect(page).toHaveURL(/\/items/);
    await expect(page.getByRole('button', { name: 'Nuevo paciente' })).toBeVisible();
    await expect(page.getByText('Ana Perez', { exact: true })).toBeVisible();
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

    await page.locator('#healthsiteId').selectOption(healthsite.id);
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
