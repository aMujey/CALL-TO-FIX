import { expect, test, type APIRequestContext, type Page } from '@playwright/test';

/**
 * Stage 5: stock in through a purchase, parts used on a job, invoice, payment and receipt,
 * then warranty and maintenance after delivery, and the customer's view. Needs OWNER_PASSWORD.
 */
const uid = () => `${Date.now().toString(36)}${Math.floor(Math.random() * 1000)}`;
const shots = process.env.E2E_SCREENSHOTS;
const OWNER = { email: process.env.OWNER_EMAIL ?? 'owner@calltofix.test', password: process.env.OWNER_PASSWORD ?? '' };
const A = '/api/v1';
const shot = async (page: Page, name: string) => { if (shots) await page.screenshot({ path: `${shots}/${name}.png`, fullPage: true }); };

async function login(page: Page, id: string, pw: string) {
  await page.goto('/login');
  await page.getByLabel('Email or mobile number').fill(id);
  await page.getByLabel('Password').fill(pw);
  await page.getByRole('button', { name: /log in|sign in/i }).click();
  await page.waitForURL((u) => !u.pathname.startsWith('/login'));
}
async function ok<T>(r: Promise<import('@playwright/test').APIResponse>): Promise<T> {
  const res = await r;
  if (!res.ok()) throw new Error(`${res.url()} ${res.status()} ${await res.text()}`);
  return res.json() as Promise<T>;
}
async function move(req: APIRequestContext, jobId: string, to: string, extra: Record<string, string> = {}) {
  await ok(req.post(`${A}/jobs/${jobId}/status`, { data: { to, ...extra } }));
}

test.describe.configure({ mode: 'serial' });
test.skip(({ browserName }) => browserName !== 'chromium');

const u = uid();
const sku = `E2E-${u}`;
const partName = `Drive belt ${u}`;
const customer = { email: `bill${u}@example.com`, password: 'secret123', mobile: `9${String(Math.floor(Math.random() * 1e6)).padStart(6, '0')}` };
let jobId = '';
let jobNumber = '';
let invoiceNumber = '';

test('stock comes in through a supplier purchase order', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop' || !OWNER.password);
  await login(page, OWNER.email, OWNER.password);
  await page.goto('/workshop/suppliers');
  await page.getByRole('button', { name: 'New supplier' }).click();
  await page.getByRole('dialog').getByLabel('Name').fill(`Male Moto Spares ${u}`);
  await page.getByRole('dialog').getByLabel('Phone').fill('3321234');
  await page.getByRole('dialog').getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText(`Male Moto Spares ${u}`)).toBeVisible();

  await page.goto('/workshop/inventory');
  await page.getByRole('button', { name: 'New item' }).click();
  const d = page.getByRole('dialog');
  await d.getByLabel('Part number / SKU').fill(sku);
  await d.getByLabel('Description').fill(partName);
  await d.getByLabel('Cost price (MVR)').fill('120');
  await d.getByLabel('Selling price (MVR)').fill('250');
  await d.getByLabel('Minimum stock').fill('4');
  await d.getByLabel('Opening stock').fill('3');
  await d.getByRole('button', { name: 'Add item' }).click();
  await expect(page.getByRole('heading', { name: partName })).toBeVisible();
  await expect(page.getByText('Low stock (minimum 4)')).toBeVisible();

  await page.goto('/workshop/purchases');
  await page.getByRole('button', { name: 'New order' }).click();
  const po = page.getByRole('dialog', { name: 'New purchase order' });
  await po.getByRole('combobox', { name: /^Supplier\*?$/ }).selectOption({ label: `Male Moto Spares ${u}` });
  await po.getByRole('button', { name: 'Add item' }).click();
  const picker = page.getByRole('dialog', { name: 'Add item to order' });
  await picker.getByLabel('Search stock').fill(sku);
  await picker.getByRole('button', { name: new RegExp(partName) }).click();
  await po.getByLabel('Quantity').fill('5');
  await po.getByRole('button', { name: 'Create order' }).click();
  await expect(page.getByRole('heading', { name: /PO-\d{4}-\d{5}/ })).toBeVisible();
  await page.getByRole('button', { name: 'Fill all outstanding' }).click();
  await page.getByRole('button', { name: 'Receive', exact: true }).click();
  await expect(page.getByText('Received', { exact: true }).first()).toBeVisible();
  await shot(page, 's5-purchase');
  await page.getByRole('link', { name: partName }).click();
  await expect(page.getByText('8', { exact: true }).first()).toBeVisible();
  await expect(page.getByText('Purchase receipt')).toBeVisible();
  await shot(page, 's5-ledger');
});

test('parts used on a job become an invoice that is paid with a receipt', async ({ page, playwright }, info) => {
  test.skip(info.project.name !== 'desktop' || !OWNER.password);
  // A customer with a portal account brings in a scooter.
  const anon = await playwright.request.newContext({ baseURL: info.project.use.baseURL });
  await ok(anon.post(`${A}/auth/register`, { headers: { 'X-Client': 'mobile' }, data: { name: `Billing Customer ${u}`, mobile: customer.mobile, email: customer.email, island: 'Malé', password: customer.password } }));
  await anon.dispose();

  // The receipt page opens the print dialog; stub it so the browser is not blocked.
  await page.addInitScript(() => { window.print = () => undefined; });
  await login(page, OWNER.email, OWNER.password);
  const req = page.request;
  const cust = (await ok<{ items: { id: string }[] }>(req.get(`${A}/customers`, { params: { q: customer.mobile } }))).items[0]!;
  const cats = await ok<{ slug: string; id: string; types: { id: string }[] }[]>(req.get(`${A}/public/equipment-categories`));
  const moto = cats.find((c) => c.slug === 'motorbikes')!;
  const eq = await ok<{ id: string }>(req.post(`${A}/equipment`, { data: { customerId: cust.id, categoryId: moto.id, typeId: moto.types[0]!.id, brand: 'Honda', model: 'Dio', serialNumber: `SN${u}`, customFields: { registrationNumber: `P-${u}` } } }));
  const catalogue = await ok<{ slug: string; services: { id: string; name: string }[] }[]>(req.get(`${A}/public/catalogue`));
  const svc = catalogue.find((c) => c.slug === 'motorbikes')!.services.find((s) => s.name === 'General servicing')!;
  const job = await ok<{ id: string; number: string }>(req.post(`${A}/jobs`, { data: { customerId: cust.id, equipmentId: eq.id, serviceId: svc.id, meterReadingIn: 15000 } }));
  jobId = job.id;
  jobNumber = job.number;
  await move(req, jobId, 'AWAITING_INSPECTION');
  await move(req, jobId, 'INSPECTION_IN_PROGRESS');
  await move(req, jobId, 'REPAIR_IN_PROGRESS', { note: 'Routine service agreed at the counter' });

  await page.goto(`/workshop/jobs/${jobId}`);
  await page.getByRole('button', { name: /^Parts/ }).click();
  await page.getByRole('button', { name: 'Record part' }).click();
  const rec = page.getByRole('dialog', { name: 'Record part used' });
  await rec.getByRole('button', { name: 'Choose from stock' }).click();
  const picker = page.getByRole('dialog', { name: 'Choose a part from stock' });
  await picker.getByLabel('Search stock').fill(sku);
  await picker.getByRole('button', { name: new RegExp(partName) }).click();
  await rec.getByLabel(/Quantity/).fill('2');
  await rec.getByRole('button', { name: 'Record', exact: true }).click();
  await expect(page.getByText(`2 × ${partName}`)).toBeVisible();
  await shot(page, 's5-job-parts');

  await page.getByRole('button', { name: 'Create invoice' }).click();
  await expect(page.getByRole('heading', { name: /Draft invoice/ })).toBeVisible();
  await expect(page.getByLabel('Description').first()).toHaveValue(partName);
  await page.getByRole('button', { name: 'Labour' }).click();
  await page.getByLabel('Description').last().fill('General service labour');
  await page.getByLabel('Unit price').last().fill('300');
  await page.getByRole('button', { name: 'Save and issue' }).click();
  await expect(page.getByRole('heading', { name: /INV-\d{4}-\d{5}/ })).toBeVisible();
  invoiceNumber = (await page.getByRole('heading', { name: /INV-/ }).textContent())!.match(/INV-\d{4}-\d{5}/)![0];
  // 2 × 250 + 300 = 800, plus 8% GST = 864.00
  await expect(page.getByText('MVR 864.00').first()).toBeVisible();
  await shot(page, 's5-invoice');

  await page.getByRole('button', { name: 'Record payment' }).click();
  const pay = page.getByRole('dialog', { name: 'Record payment' });
  await pay.getByLabel(/Amount/).fill('500');
  await pay.getByRole('button', { name: 'Save and print receipt' }).click();
  await expect(page.getByRole('heading', { name: /Receipt RCPT-\d{4}-\d{5}/ })).toBeVisible();
  await expect(page.getByText('MVR 364.00')).toBeVisible();
  await shot(page, 's5-receipt');
  await page.getByRole('link', { name: `Invoice ${invoiceNumber}` }).click();
  await page.getByRole('button', { name: 'Record payment' }).click();
  await page.getByRole('dialog', { name: 'Record payment' }).getByRole('button', { name: 'Save and print receipt' }).click();
  await expect(page.getByRole('heading', { name: /Receipt RCPT-/ })).toBeVisible();
  await page.goto('/workshop/invoices');
  await page.getByRole('button', { name: 'Paid', exact: true }).click();
  await expect(page.getByRole('link', { name: invoiceNumber })).toBeVisible();
});

test('delivery creates warranties and a maintenance schedule the customer can see', async ({ page, browser }, info) => {
  test.skip(info.project.name !== 'desktop' || !OWNER.password || !jobId);
  await login(page, OWNER.email, OWNER.password);
  const req = page.request;
  await ok(req.patch(`${A}/jobs/${jobId}/sections/execution`, { data: { workPerformed: 'Changed oil and drive belt' } }));
  await move(req, jobId, 'TESTING');
  await ok(req.patch(`${A}/jobs/${jobId}/sections/testing`, { data: { testResults: 'Road test OK' } }));
  await move(req, jobId, 'QUALITY_CHECK');
  await move(req, jobId, 'READY_FOR_COLLECTION');
  await move(req, jobId, 'DELIVERED', { handoverTo: 'Owner in person' });

  await page.goto(`/workshop/jobs/${jobId}`);
  await expect(page.getByText('Labour warranty')).toBeVisible();
  await expect(page.getByText('Part warranty')).toBeVisible();
  await page.goto('/workshop/warranties');
  await page.getByRole('button', { name: 'Active', exact: true }).click();
  await page.getByLabel('Search warranties').fill(jobNumber);
  await expect(page.getByRole('link', { name: jobNumber }).first()).toBeVisible();
  await page.goto('/workshop/maintenance');
  await page.getByRole('button', { name: 'All active' }).click();
  await page.getByLabel('Search schedules').fill(`SN${u}`);
  await expect(page.getByText('General servicing').first()).toBeVisible();
  await shot(page, 's5-maintenance');

  const ctx = await browser.newContext();
  const cp = await ctx.newPage();
  await login(cp, customer.email, customer.password);
  await cp.goto('/portal/invoices');
  await cp.getByRole('link', { name: new RegExp(invoiceNumber) }).click();
  await expect(cp.getByText('Paid', { exact: true }).first()).toBeVisible();
  await expect(cp.getByText('MVR 864.00').first()).toBeVisible();
  await shot(cp, 's5-portal-invoice');
  await cp.goto('/portal/warranties');
  await expect(cp.getByText(/Labour warranty/).first()).toBeVisible();
  await expect(cp.getByText('General servicing', { exact: true })).toBeVisible();
  await shot(cp, 's5-portal-warranty');
  await ctx.close();
});
