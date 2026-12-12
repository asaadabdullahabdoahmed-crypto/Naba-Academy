import { mkdirSync } from 'node:fs';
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

const databaseUrl = process.env.NABA_ISOLATED_DATABASE_URL;
if (!databaseUrl) {
  throw new Error('NABA_ISOLATED_DATABASE_URL is required.');
}

const parsed = new URL(databaseUrl);
const databaseName = decodedDatabaseName(parsed.pathname);
if (!allowedHosts.has(parsed.hostname) || parsed.port !== '55432') {
  throw new Error('Refusing backup: only the loopback isolated PostgreSQL port 55432 is allowed.');
}
if (!allowedDatabases.has(databaseName)) {
  throw new Error(`Refusing backup: database "${databaseName}" is not in the isolated allowlist.`);
}
if (process.env.NODE_ENV === 'production' || process.env.NODE_ENV === 'staging') {
  throw new Error('Refusing backup outside development/test isolation.');
}

const backupsDirectory = resolve('backups');
mkdirSync(backupsDirectory, { recursive: true });
const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
const outputFile = resolve(backupsDirectory, `${databaseName}-${timestamp}.dump`);

const result = spawnSync(
  'pg_dump',
  ['--format=custom', '--no-owner', '--no-privileges', '--file', outputFile, databaseUrl],
  { stdio: 'inherit' },
);

if (result.status !== 0) {
  process.exit(result.status ?? 1);
}

console.log(`Isolated database backup created: ${outputFile}`);

function decodedDatabaseName(pathname) {
  return decodeURIComponent(pathname.replace(/^\//, ''));
}
