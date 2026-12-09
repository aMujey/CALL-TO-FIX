import { expect, test } from '@playwright/test';

const uid = () => `${Date.now().toString(36)}${Math.floor(Math.random() * 1000)}`;
const shots = process.env.E2E_SCREENSHOTS;

test('Workflow A+B: visitor registers, adds a motorbike and books an instant slot', async ({ page }, info) => {
  const u = uid();
  await page.goto('/');
  await expect(page.getByRole('heading', { name: /Your Trusted Partner for/ })).toBeVisible();
  if (shots) await page.screenshot({ path: `${shots}/${info.project.name}-home.png`, fullPage: true });

  await page.goto('/services');
  await expect(page.getByRole('heading', { name: 'Motorbikes & Scooters' }).first()).toBeVisible();

  // Register
  await page.goto('/register');
  await page.getByLabel('Full name').fill(`E2E Customer ${u}`);
  await page.getByLabel('Mobile number').fill(`9${String(Math.floor(Math.random() * 1e6)).padStart(6, '0')}`);
  await page.getByLabel('Email').fill(`e2e${u}@example.com`);
  await page.getByLabel('Island / location').selectOption('Malé');
  await page.getByLabel('Password').fill('secret123');
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page).toHaveURL(/\/portal/);
  await expect(page.getByText('Your account is ready')).toBeVisible();
  if (shots) await page.screenshot({ path: `${shots}/${info.project.name}-dashboard.png`, fullPage: true });

  // Register equipment
  await page.goto('/portal/equipment/new');
  await page.getByText('Motorbikes & Scooters').click();
  await page.getByLabel('Brand').fill('Honda');
  await page.getByLabel('Model', { exact: true }).fill('Dio');
  await page.getByLabel('Registration number').fill(`P-${u}`);
  await page.getByLabel('Current mileage (km)').fill('15000');
  await page.getByRole('button', { name: 'Register equipment' }).click();
  await expect(page.getByText(/EQ-\d{5}/)).toBeVisible();
  if (shots) await page.screenshot({ path: `${shots}/${info.project.name}-equipment.png`, fullPage: true });

  // Book an instant slot
  await page.getByRole('link', { name: 'New service request' }).click();
  await page.getByRole('button', { name: /^General servicing/ }).click();
  await page.getByLabel('Describe the problem').fill('Due for periodic service, brakes feel soft');
  const slot = page.locator('button[aria-pressed]').first();
  await expect(slot).toBeVisible();
  await slot.click();
  if (shots) await page.screenshot({ path: `${shots}/${info.project.name}-booking.png`, fullPage: true });
  await page.getByRole('button', { name: 'Confirm booking' }).click();
  await expect(page.getByText('Your appointment is confirmed')).toBeVisible();
  await expect(page.getByText(/SR-\d{4}-\d{5}/).first()).toBeVisible();
  if (shots) await page.screenshot({ path: `${shots}/${info.project.name}-confirmed.png`, fullPage: true });

  // Appears in My Bookings and notifications
  await page.goto('/portal/requests');
  await expect(page.getByText('General servicing').first()).toBeVisible();
});

test('protected pages redirect to login', async ({ page }) => {
  await page.goto('/portal/equipment');
  await expect(page).toHaveURL(/\/login\?next=/);
});
