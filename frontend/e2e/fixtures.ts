import { test as base, expect, type Page } from '@playwright/test';

export const E2E_HEALTHSITE = {
  id: 'e2e-healthsite-1',
  name: 'Hospital E2E',
  city: 'La Plata',
  address: 'Calle Playwright 100',
  type: 'hospital',
  latitude: null,
  longitude: null,
  googleMapsUrl: null,
};

export const CREDENTIALS = {
  admin: { email: 'admin@example.test', password: 'Admin1234!' },
  administrative: {
    email: 'administrative@example.test',
    password: 'Administrative1234!',
  },
  professional: { email: 'professional@example.test', password: 'Professional1234!' },
  legacyUser: { email: 'user@example.test', password: 'User1234!' },
};

export async function stubHealthsites(page: Page): Promise<void> {
  await page.route('**/api/v1/healthsites', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify([E2E_HEALTHSITE]),
    });
  });
  await page.route('**/api/healthsites', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify([E2E_HEALTHSITE]),
    });
  });
}

export async function loginWithEmail(page: Page, email: string, password: string): Promise<void> {
  await page.goto('/login');
  await page.locator('#login-email').fill(email);
  await page.locator('#login-password').fill(password);
  await page.getByRole('button', { name: 'Iniciar sesión con Email' }).click();
  await expect(page).toHaveURL(/\/(items|cuenta-estado)/, { timeout: 30_000 });
}

export const test = base.extend({
  page: async ({ page }, use) => {
    await stubHealthsites(page);
    await use(page);
  },
});

export { expect };
