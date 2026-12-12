import { chromium } from 'playwright';

const baseUrl = 'http://127.0.0.1:3000';
const apiUrl = 'http://127.0.0.1:4000/api/v1';
const password = process.env.NABA_UAT_PASSWORD;
if (!password) throw new Error('Set NABA_UAT_PASSWORD for isolated UAT.');
const lessonId = '8bc9e755-bba6-4564-b13f-c6ca6d000493';
const sectionId = '20000000-0000-4000-8000-000000000009';
const courseId = sectionId;

const accounts = [
  { email: 'student@naba.test', path: '/en/student/dashboard' },
  { email: 'instructor@naba.test', path: '/en/instructor/dashboard' },
  { email: 'proctor@naba.test', path: '/en/department/dashboard' },
  { email: 'admin@naba.test', path: '/en/admin/dashboard' },
];

const browser = await chromium.launch({ headless: true });
const failures = [];

async function login(email) {
  const context = await browser.newContext({ locale: 'en-US' });
  const page = await context.newPage();
  await page.goto(`${baseUrl}/en/auth/login`, { waitUntil: 'networkidle' });
  await page.locator('#login-identifier').fill(email);
  await page.locator('#login-password').fill(password);
  await Promise.all([
    page.waitForURL((url) => url.pathname.endsWith('/dashboard'), { timeout: 15000 }),
    page.locator('button[type="submit"]').click(),
  ]);
  return { context, page };
}

async function csrfHeaders(context) {
  const cookies = await context.cookies();
  const csrf = cookies.find((cookie) => cookie.name === 'naba_csrf');
  return csrf ? { 'x-csrf-token': csrf.value } : {};
}

for (const account of accounts) {
  const { context, page } = await login(account.email);
  await page.waitForLoadState('networkidle');
  if (!page.url().endsWith(account.path)) {
    failures.push(`${account.email}: expected ${account.path}, received ${page.url()}`);
  }
  await context.close();
}

const student = await login('student@naba.test');
await student.page.goto(
  `${baseUrl}/en/student/courses/${courseId}/lessons/${lessonId}`,
  { waitUntil: 'networkidle' },
);

const initialPageErrors = [];
student.page.on('pageerror', (error) => initialPageErrors.push(error.message));
await student.page.waitForTimeout(500);

await student.page.reload({ waitUntil: 'networkidle' });
const progressEvidence = await student.page.evaluate(
  async ({ apiUrl, moduleId }) => {
    const response = await fetch(`${apiUrl}/academic/learning/modules/${moduleId}/lessons`, {
    credentials: 'include',
    });
    const body = await response.json();
    const lesson = body?.data?.find((item) => item.id === '8bc9e755-bba6-4564-b13f-c6ca6d000493');
    return { status: response.status, lessonPublished: Boolean(lesson), progressPercent: lesson?.progressPercent };
  },
  { apiUrl, moduleId: 'ebbd2b8d-650d-4a63-af11-b982620365c5' },
);
if (progressEvidence.status !== 201 && progressEvidence.status !== 200) {
  failures.push(`student lesson refresh: HTTP ${progressEvidence.status}`);
}
if (!progressEvidence.lessonPublished) {
  failures.push('student lesson refresh: published lesson not returned');
}
if (progressEvidence.progressPercent !== 100) {
  failures.push(`student lesson refresh: expected 100%, received ${progressEvidence.progressPercent}`);
}

const negativeChecks = await student.page.evaluate(
  async ({ apiUrl, sectionId }) => {
    await fetch(`${apiUrl}/auth/csrf`, { credentials: 'include' });
    const otherSection = await fetch(`${apiUrl}/academic/learning/sections/00000000-0000-4000-8000-000000000001/modules`, {
    credentials: 'include',
    });
    const instructorManage = await fetch(
    `${apiUrl}/academic/learning/sections/${sectionId}/manage/modules`,
    { credentials: 'include' },
    );
    return {
    otherSection: otherSection.status,
    instructorManage: instructorManage.status,
    };
  },
  { apiUrl, sectionId },
);
if (negativeChecks.otherSection !== 403) {
  failures.push(`un-enrolled section: expected 403, received ${negativeChecks.otherSection}`);
}
if (negativeChecks.instructorManage !== 403) {
  failures.push(`student instructor endpoint: expected 403, received ${negativeChecks.instructorManage}`);
}

const logoutResponse = await student.page.evaluate(
  async ({ apiUrl, csrf }) => {
    const response = await fetch(`${apiUrl}/auth/logout`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...csrf },
    });
    return { ok: response.ok, status: response.status };
  },
  { apiUrl, csrf: await csrfHeaders(student.context) },
);
if (!logoutResponse.ok) {
  failures.push(`logout: HTTP ${logoutResponse.status}`);
}

await student.context.close();
const relogin = await login('student@naba.test');
await relogin.page.goto(
  `${baseUrl}/en/student/courses/${courseId}/lessons/${lessonId}`,
  { waitUntil: 'networkidle' },
);
await relogin.page.reload({ waitUntil: 'networkidle' });
const reloginEvidence = await relogin.page.evaluate(
  async ({ apiUrl, moduleId }) => {
    const response = await fetch(`${apiUrl}/academic/learning/modules/${moduleId}/lessons`, {
    credentials: 'include',
    });
    const body = await response.json();
    const lesson = body?.data?.find((item) => item.id === '8bc9e755-bba6-4564-b13f-c6ca6d000493');
    return { status: response.status, lessonPublished: Boolean(lesson), progressPercent: lesson?.progressPercent };
  },
  { apiUrl, moduleId: 'ebbd2b8d-650d-4a63-af11-b982620365c5' },
);
if (!reloginEvidence.lessonPublished) {
  failures.push('student lesson re-login: published lesson not returned');
}
if (reloginEvidence.progressPercent !== 100) {
  failures.push(`student lesson re-login: expected 100%, received ${reloginEvidence.progressPercent}`);
}

for (const width of [360, 390, 768, 1280, 1920]) {
  await relogin.page.setViewportSize({ width, height: 900 });
  await relogin.page.waitForTimeout(150);
  const overflow = await relogin.page.evaluate(() => ({
    document: document.documentElement.scrollWidth > document.documentElement.clientWidth,
    body: document.body.scrollWidth > document.body.clientWidth,
  }));
  if (overflow.document || overflow.body) {
    failures.push(`student lesson viewport ${width}px: horizontal overflow`);
  }
}
await relogin.context.close();

if (initialPageErrors.length) {
  failures.push(`student lesson page errors: ${initialPageErrors.join('; ')}`);
}

await browser.close();

if (failures.length) {
  console.error(JSON.stringify({ result: 'FAIL', failures }, null, 2));
  process.exit(1);
}

console.log(JSON.stringify({
  result: 'PASS',
  crossRoleDashboards: accounts.length,
  lesson: { published: true, refreshed: true, reloggedIn: true },
  negativeAuthorization: negativeChecks,
  responsiveViewports: [360, 390, 768, 1280, 1920],
}, null, 2));
