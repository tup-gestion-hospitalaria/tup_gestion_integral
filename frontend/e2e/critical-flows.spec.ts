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

  test('usuario común no permanece en alta de paciente', async ({ page }) => {
    await loginWithEmail(page, CREDENTIALS.user.email, CREDENTIALS.user.password);
    await page.goto('/items/nuevo');
    await expect(page).not.toHaveURL(/\/items\/nuevo/);
  });

  test('admin rechaza alta inválida y registra paciente válido', async ({ page }) => {
    const uniqueDoc = `${Date.now()}`.slice(-8);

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

    await page.locator('#birthDate').fill('10-05-1995');
    await page.locator('#insuranceName').fill('OSDE');
    await page.locator('#affiliateNumber').fill('998877');
    await page.getByRole('button', { name: 'Dar de alta' }).click();
    await expect(page).toHaveURL(/\/items/);
    await expect(page.getByText('E2E Paciente', { exact: true })).toBeVisible();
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

    await loginWithEmail(page, CREDENTIALS.user.email, CREDENTIALS.user.password);
    await page.goto('/pacientes/patient-2');
    await expect(page.locator('.ficha-bar')).toBeVisible({ timeout: 20_000 });
    await page.getByRole('button', { name: 'Derivar' }).click();
    await expect(page).toHaveURL(/\/pacientes\/patient-2\/derivar/);

    await page.locator('#healthsiteId').selectOption(healthsite.id);
    await page.locator('#reason').fill('ab');
    await page.getByRole('button', { name: 'Crear derivación' }).click();
    await expect(page).toHaveURL(/\/derivar/);

    await page.locator('#reason').fill('Evaluación cardiológica de rutina para E2E');
    await page.getByRole('button', { name: 'Crear derivación' }).click();
    await expect(page).toHaveURL(/\/derivaciones\//);
    await expect(page.getByRole('button', { name: 'Aceptar' })).toHaveCount(0);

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
