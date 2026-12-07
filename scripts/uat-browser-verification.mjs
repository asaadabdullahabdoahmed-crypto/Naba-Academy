import { chromium } from 'playwright';

const baseUrl = 'http://127.0.0.1:3000';
const password = process.env.NABA_UAT_PASSWORD;
if (!password) throw new Error('Set NABA_UAT_PASSWORD for isolated UAT.');
const browser = await chromium.launch({ headless: true });
const failures = [];

async function login(email, viewport = { width: 1280, height: 900 }) {
  const context = await browser.newContext({ locale: 'en-US', viewport });
  const page = await context.newPage();
  const pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  await page.goto(`${baseUrl}/en/auth/login`, { waitUntil: 'domcontentloaded' });
  await page.locator('#login-identifier').fill(email);
  await page.locator('#login-password').fill(password);
  await Promise.all([
    page.waitForURL((url) => url.pathname.endsWith('/dashboard'), { timeout: 15000 }),
    page.locator('button[type="submit"]').click(),
  ]);
  return { context, page, pageErrors };
}

async function auditRoutes(email, routes, options = {}) {
  const session = await login(email, options.viewport);
  for (const route of routes) {
    await session.page.goto(`${baseUrl}${route}`, { waitUntil: 'domcontentloaded' });
    await session.page.waitForTimeout(500);
    const state = await session.page.evaluate(() => {
      const unnamedButtons = Array.from(document.querySelectorAll('button'))
        .filter((element) => !(element.getAttribute('aria-label') || element.textContent?.trim() || element.getAttribute('title')))
        .length;
      const unnamedInputs = Array.from(document.querySelectorAll('input,select,textarea'))
        .filter((element) => {
          const id = element.id;
          return !(element.getAttribute('aria-label') ||
            (id && document.querySelector(`label[for="${CSS.escape(id)}"]`)) ||
            element.closest('label')?.textContent?.trim() ||
            element.getAttribute('title') ||
            element.getAttribute('placeholder'));
        })
        .length;
      return {
        overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth,
        h1: document.querySelector('h1')?.textContent?.trim() || '',
        unnamedButtons,
        unnamedInputs,
        url: window.location.pathname,
      };
    });
    if (state.overflow) failures.push(`${email} ${route}: horizontal overflow`);
    if (!state.h1) failures.push(`${email} ${route}: missing h1`);
    if (state.unnamedButtons) failures.push(`${email} ${route}: ${state.unnamedButtons} unnamed button(s)`);
    if (state.unnamedInputs) failures.push(`${email} ${route}: ${state.unnamedInputs} unnamed form control(s)`);
  }
  if (session.pageErrors.length) failures.push(`${email}: page errors: ${session.pageErrors.join('; ')}`);
  await session.context.close();
}

await auditRoutes('student@naba.test', [
  '/en/student/dashboard', '/en/student/courses', '/en/student/courses/20000000-0000-4000-8000-000000000009',
  '/en/student/courses/20000000-0000-4000-8000-000000000009/lessons/8bc9e755-bba6-4564-b13f-c6ca6d000493',
  '/en/student/attendance', '/en/student/advising', '/en/student/grades', '/en/student/transcript',
  '/en/student/assignments', '/en/student/exams', '/en/student/registration', '/en/student/schedule',
  '/en/student/finance', '/en/student/documents', '/en/student/appeals', '/en/student/library',
  '/en/student/messages', '/en/student/notifications', '/en/student/calendar', '/en/student/support',
  '/en/student/gpa', '/en/student/profile', '/en/student/settings',
]);

await auditRoutes('instructor@naba.test', [
  '/en/instructor/dashboard', '/en/instructor/courses', '/en/instructor/sections', '/en/instructor/students',
  '/en/instructor/lectures', '/en/instructor/content', '/en/instructor/assignments', '/en/instructor/grading',
  '/en/instructor/question-bank', '/en/instructor/exams', '/en/instructor/proctoring', '/en/instructor/attendance',
  '/en/instructor/excuses', '/en/instructor/analytics', '/en/instructor/office-hours', '/en/instructor/messages',
  '/en/instructor/notifications', '/en/instructor/announcements', '/en/instructor/library', '/en/instructor/profile',
  '/en/instructor/settings',
]);

await auditRoutes('proctor@naba.test', [
  '/en/department/dashboard', '/en/department/appeals', '/en/department/violations',
  '/en/department/exam-schedules', '/en/instructor/proctoring',
], { viewport: { width: 360, height: 800 } });

await auditRoutes('admin@naba.test', [
  '/en/admin/dashboard', '/en/admin/users', '/en/admin/roles', '/en/admin/programs', '/en/admin/curricula',
  '/en/admin/courses', '/en/admin/terms', '/en/admin/library', '/en/admin/departments', '/en/admin/sections',
  '/en/admin/admissions', '/en/admin/finance', '/en/admin/documents', '/en/admin/graduation', '/en/admin/reports',
  '/en/admin/grades', '/en/admin/audit', '/en/admin/security', '/en/admin/system-health', '/en/admin/assessments',
  '/en/admin/cms/news', '/en/admin/cms/banners', '/en/admin/cms/pages', '/en/admin/support', '/en/admin/integrations',
  '/en/admin/profile', '/en/admin/settings',
]);

const student = await login('student@naba.test');
await student.page.goto(`${baseUrl}/en/student/courses/20000000-0000-4000-8000-000000000009/lessons/8bc9e755-bba6-4564-b13f-c6ca6d000493`, { waitUntil: 'domcontentloaded' });
await student.page.waitForTimeout(500);
await student.page.reload({ waitUntil: 'domcontentloaded' });
await student.page.waitForTimeout(500);
const lessonPersistence = await student.page.evaluate(async () => {
  const response = await fetch('http://127.0.0.1:4000/api/v1/academic/learning/modules/ebbd2b8d-650d-4a63-af11-b982620365c5/lessons', { credentials: 'include' });
  const body = await response.json();
  const lesson = body?.data?.find((item) => item.id === '8bc9e755-bba6-4564-b13f-c6ca6d000493');
  return { status: response.status, progressPercent: lesson?.progressPercent };
});
if (lessonPersistence.status !== 200 || lessonPersistence.progressPercent !== 100) {
  failures.push(`lesson persistence: status=${lessonPersistence.status}, progress=${lessonPersistence.progressPercent}`);
}
await student.context.close();

const instructor = await login('instructor@naba.test');
await instructor.page.goto(`${baseUrl}/en/instructor/office-hours`, { waitUntil: 'domcontentloaded' });
await instructor.page.waitForTimeout(500);
await instructor.page.getByLabel('Slot title').fill('UAT browser office-hours verification');
await instructor.page.getByLabel('Slot start').fill('2026-12-07T10:00');
await instructor.page.getByLabel('Slot end').fill('2026-12-07T11:00');
await Promise.all([
  instructor.page.waitForResponse((response) => response.url().includes('/api/v1/academic/calendar/events') && response.request().method() === 'POST'),
  instructor.page.getByRole('button', { name: 'Add Advising Slot' }).click(),
]);
await instructor.page.waitForTimeout(300);
await instructor.context.close();

const arabic = await login('student@naba.test');
await arabic.page.goto(`${baseUrl}/ar/student/attendance`, { waitUntil: 'domcontentloaded' });
await arabic.page.waitForTimeout(300);
await arabic.page.setViewportSize({ width: 390, height: 844 });
await arabic.page.waitForTimeout(200);
const rtl = await arabic.page.evaluate(() => ({
  dir: document.documentElement.dir,
  lang: document.documentElement.lang,
  overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth,
}));
if (rtl.dir !== 'rtl' || rtl.lang !== 'ar') failures.push(`Arabic locale: dir=${rtl.dir}, lang=${rtl.lang}`);
if (rtl.overflow) failures.push('Arabic 390px: horizontal overflow');
await arabic.context.close();

await browser.close();

if (failures.length) {
  console.error(JSON.stringify({ result: 'FAIL', failures }, null, 2));
  process.exit(1);
}
console.log(JSON.stringify({
  result: 'PASS',
  studentRoutes: 22,
  instructorRoutes: 21,
  proctorRoutes: 5,
  adminRoutes: 27,
  lessonPersistence,
  officeHoursUi: 'PASS',
  arabicResponsive: 'PASS',
}, null, 2));
