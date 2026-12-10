import { devices, expect, test, type Page } from '@playwright/test';

/**
 * Workflow C–E: a request that needs workshop confirmation goes through confirmation,
 * receiving, inspection, quotation approval and repair. Needs OWNER_EMAIL / OWNER_PASSWORD.
 */
const uid = () => `${Date.now().toString(36)}${Math.floor(Math.random() * 1000)}`;
const shots = process.env.E2E_SCREENSHOTS;
const OWNER = { email: process.env.OWNER_EMAIL ?? 'owner@calltofix.test', password: process.env.OWNER_PASSWORD ?? '' };

async function login(page: Page, id: string, pw: string) {
  await page.goto('/login');
  await page.getByLabel('Email or mobile number').fill(id);
  await page.getByLabel('Password').fill(pw);
  await page.getByRole('button', { name: /log in|sign in/i }).click();
  await page.waitForURL((u) => !u.pathname.startsWith('/login'));
}
const shot = async (page: Page, name: string) => { if (shots) await page.screenshot({ path: `${shots}/${name}.png`, fullPage: true }); };

test.describe.configure({ mode: 'serial' });
test.skip(({ browserName }) => browserName !== 'chromium');

let customerEmail = '';
let jobUrl = '';
let techCreds = { email: '', password: '' };

test('customer submits a request that needs confirmation', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop');
  const u = uid();
  customerEmail = `ws${u}@example.com`;
  await page.goto('/register');
  await page.getByLabel('Full name').fill(`Workshop Flow ${u}`);
  await page.getByLabel('Mobile number').fill(`9${String(Math.floor(Math.random() * 1e6)).padStart(6, '0')}`);
  await page.getByLabel('Email').fill(customerEmail);
  await page.getByLabel('Island / location').selectOption('Malé');
  await page.getByLabel('Password').fill('secret123');
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page).toHaveURL(/\/portal/);
  await page.goto('/portal/equipment/new');
  await page.getByText('Motorbikes & Scooters').click();
  await page.getByLabel('Brand').fill('Suzuki');
  await page.getByLabel('Model', { exact: true }).fill('Address');
  await page.getByLabel('Registration number').fill(`P-${u}`);
  await page.getByLabel('Current mileage (km)').fill('21000');
  await page.getByRole('button', { name: 'Register equipment' }).click();
  await expect(page.getByText(/EQ-\d{5}/)).toBeVisible();
  await page.getByRole('link', { name: 'New service request' }).click();
  await page.getByRole('button', { name: /^Engine troubleshooting/ }).click();
  await page.getByLabel('Describe the problem').fill('Engine cuts out when idling at traffic lights');
  await page.getByRole('button', { name: 'Submit request' }).click();
  await expect(page.getByText('Request received')).toBeVisible();
});

test('workshop creates a technician, confirms, receives and quotes', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop' || !OWNER.password);
  await login(page, OWNER.email, OWNER.password);
  await expect(page).toHaveURL(/\/workshop/);
  await expect(page.getByRole('heading', { name: 'Workshop dashboard' })).toBeVisible();
  await shot(page, 'ws-dashboard');

  // Technician with the motorbike skill
  const u = uid();
  await page.goto('/workshop/technicians');
  await page.getByRole('button', { name: 'Add technician' }).click();
  await page.getByLabel('Name').fill(`Tech ${u}`);
  await page.getByLabel('Login email').fill(`tech${u}@calltofix.test`);
  await page.getByRole('button', { name: 'Motorbikes & Scooters' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Save' }).click();
  const pw = await page.locator('code').first().textContent();
  techCreds = { email: `tech${u}@calltofix.test`, password: pw!.trim() };
  await shot(page, 'ws-technicians');

  // Find the request
  await page.goto('/workshop/requests');
  await page.getByLabel('Search requests').fill('Workshop Flow');
  await page.getByRole('link', { name: /SR-\d{4}-\d{5}/ }).first().click();
  await expect(page.getByText('Engine cuts out when idling')).toBeVisible();
  await page.getByRole('button', { name: 'Accept' }).click();
  await expect(page.getByText('Accepted').first()).toBeVisible();
  await page.getByRole('button', { name: 'Confirm appointment' }).click();
  await page.getByLabel('Technician', { exact: true }).selectOption({ label: `Tech ${u} · Motorbikes & Scooters` });
  await page.getByLabel('Start time').fill('10:00');
  await page.getByLabel('Allow a time outside').check();
  await page.getByRole('dialog').getByRole('button', { name: 'Confirm', exact: true }).click();
  await expect(page.getByText('Appointment confirmed').first()).toBeVisible();
  await shot(page, 'ws-request');

  // Receive -> job card
  await page.getByRole('button', { name: /Receive equipment/ }).click();
  await page.getByLabel('Condition when received').fill('Minor scratches, mirror loose');
  await page.getByLabel('Accessories received').fill('Key, helmet');
  await page.getByRole('dialog').getByRole('button', { name: 'Create job card' }).click();
  await expect(page).toHaveURL(/\/workshop\/jobs\//);
  jobUrl = page.url();
  await expect(page.getByText(/JC-\d{4}-\d{5}/).first()).toBeVisible();
  await shot(page, 'ws-job');

  // Inspection
  await page.getByRole('button', { name: /^Inspection/ }).click();
  await page.getByRole('button', { name: 'Start inspection' }).first().click();
  await page.getByLabel('Summary of findings').fill('Idle air valve dirty, spark plug worn');
  for (const b of await page.getByRole('button', { name: /^(Pass|Normal)$/ }).all()) await b.click();
  for (const n of await page.locator('input[type=number][aria-label]').all()) await n.fill('3');
  await shot(page, 'ws-inspection');
  await page.getByRole('button', { name: 'Complete inspection' }).click();
  await expect(page.getByText(/Inspection completed/).first()).toBeVisible();

  // Quotation
  await page.getByRole('button', { name: /^Quotations/ }).click();
  await page.getByRole('button', { name: 'New quotation' }).click();
  await expect(page).toHaveURL(/\/workshop\/quotations\//);
  await page.getByLabel('Description').first().fill('Clean idle valve and tune');
  await page.getByLabel('Unit price').first().fill('350');
  await page.getByRole('button', { name: 'Part', exact: true }).click();
  await page.getByLabel('Description').nth(1).fill('Spark plug NGK');
  await page.getByLabel('Unit price').nth(1).fill('95.50');
  await expect(page.getByText('Total', { exact: true })).toBeVisible();
  await shot(page, 'ws-quotation');
  await page.getByRole('button', { name: 'Save and send to customer' }).click();
  await expect(page.getByText('Awaiting approval').first()).toBeVisible();
});

test('customer approves the quotation', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop' || !OWNER.password);
  await login(page, customerEmail, 'secret123');
  await page.goto('/portal/jobs');
  await page.getByRole('link').filter({ hasText: 'Suzuki Address' }).first().click();
  await expect(page.getByText('Your approval is needed')).toBeVisible();
  await shot(page, 'portal-job');
  await page.getByRole('link', { name: 'Review and respond' }).click();
  await page.getByRole('button', { name: 'Approve' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Approve' }).click();
  await expect(page.getByText('You approved this quotation')).toBeVisible();
  await shot(page, 'portal-quotation');
});

test('technician does the repair on a phone', async ({ browser }, info) => {
  test.skip(info.project.name !== 'desktop' || !OWNER.password || !techCreds.email);
  const ctx = await browser.newContext({ ...devices['Pixel 7'], baseURL: info.project.use.baseURL });
  const page = await ctx.newPage();
  await login(page, techCreds.email, techCreds.password);
  await expect(page).toHaveURL(/\/technician/);
  await page.getByRole('link').filter({ hasText: 'Suzuki Address' }).first().click();
  await page.getByRole('button', { name: 'Accept this job' }).click();
  await page.getByRole('button', { name: 'Start / resume repair' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Confirm' }).click();
  await expect(page.getByText('Repair in progress').first()).toBeVisible();
  await shot(page, 'tech-job');
  await ctx.close();
});
