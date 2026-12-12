import { chromium } from 'playwright';

const baseUrl = 'http://127.0.0.1:3000';
const password = process.env.NABA_UAT_PASSWORD;
if (!password) throw new Error('Set NABA_UAT_PASSWORD for isolated UAT.');

const browser = await chromium.launch({ headless: true });
const failures = [];

async function login(email) {
  const context = await browser.newContext({ locale: 'en-US', viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(`${baseUrl}/en/auth/login`, { waitUntil: 'networkidle' });
  await page.locator('#login-identifier').fill(email);
  await page.locator('#login-password').fill(password);
  await Promise.all([
    page.waitForURL((url) => url.pathname.endsWith('/dashboard'), { timeout: 15000 }),
    page.locator('button[type="submit"]').click(),
  ]);
  return { context, page, errors };
}

async function auditRoutes(email, routes) {
  const session = await login(email);
  for (const route of routes) {
    await session.page.goto(`${baseUrl}${route}`, { waitUntil: 'networkidle' });
    await session.page.waitForTimeout(250);
    const state = await session.page.evaluate(() => ({
      overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth,
      title: document.querySelector('h1')?.textContent?.trim() || '',
      url: window.location.pathname,
    }));
    if (state.overflow) failures.push(`${email} ${route}: horizontal overflow`);
    if (!state.title) failures.push(`${email} ${route}: missing h1`);
  }
  if (session.errors.length) failures.push(`${email}: ${session.errors.join('; ')}`);
  await session.context.close();
}

await auditRoutes('student@naba.test', [
  '/en/student/attendance',
  '/en/student/advising',
  '/en/student/transcript',
  '/en/student/lectures',
  '/en/student/courses/20000000-0000-4000-8000-000000000009/quiz',
]);
await auditRoutes('instructor@naba.test', [
  '/en/instructor/attendance',
  '/en/instructor/analytics',
  '/en/instructor/office-hours',
  '/en/instructor/live',
]);
await auditRoutes('admin@naba.test', [
  '/en/admin/curricula',
  '/en/admin/security',
  '/en/admin/integrations',
  '/en/admin/cms/news',
  '/en/admin/cms/banners',
  '/en/admin/cms/pages',
]);

await browser.close();

if (failures.length) {
  console.error(JSON.stringify({ result: 'FAIL', failures }, null, 2));
  process.exit(1);
}
console.log(JSON.stringify({
  result: 'PASS',
  studentRoutes: 5,
  instructorRoutes: 4,
  adminRoutes: 6,
}, null, 2));
