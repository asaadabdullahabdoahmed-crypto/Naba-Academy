import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { spawnSync } from 'node:child_process';

const allowedHosts = new Set(['127.0.0.1', 'localhost', '::1']);
const allowedDatabases = new Set([
  'naba_academy_isolated',
  'naba_academic_test',
  'naba_academic_operations_test',
  'naba_academic_rc_learning_20261201',
  'naba_academic_restore_test',
]);

const dumpArg = process.argv[2];
if (!dumpArg) {
  throw new Error('Usage: npm run db:restore:isolated -- <backup.dump>');
}
const dumpFile = resolve(dumpArg);
if (!existsSync(dumpFile)) {
  throw new Error(`Backup file does not exist: ${dumpFile}`);
}

const databaseUrl = process.env.NABA_ISOLATED_DATABASE_URL;
if (!databaseUrl) {
  throw new Error('NABA_ISOLATED_DATABASE_URL is required.');
}
if (process.env.NABA_RESTORE_AUTHORIZED !== 'true') {
  throw new Error('Set NABA_RESTORE_AUTHORIZED=true only after explicitly authorizing an isolated restore.');
}

const parsed = new URL(databaseUrl);
const databaseName = decodeURIComponent(parsed.pathname.replace(/^\//, ''));
if (!allowedHosts.has(parsed.hostname) || parsed.port !== '55432') {
  throw new Error('Refusing restore: only the loopback isolated PostgreSQL port 55432 is allowed.');
}
if (!allowedDatabases.has(databaseName)) {
  throw new Error(`Refusing restore: database "${databaseName}" is not in the isolated allowlist.`);
}
if (process.env.NODE_ENV === 'production' || process.env.NODE_ENV === 'staging') {
  throw new Error('Refusing restore outside development/test isolation.');
}

const result = spawnSync(
  'pg_restore',
  [
    '--clean',
    '--if-exists',
    '--no-owner',
    '--no-privileges',
    '--exit-on-error',
    '--dbname',
    databaseUrl,
    dumpFile,
  ],
  { stdio: 'inherit' },
);

if (result.status !== 0) {
  process.exit(result.status ?? 1);
}

console.log(`Isolated database restore completed: ${databaseName}`);
