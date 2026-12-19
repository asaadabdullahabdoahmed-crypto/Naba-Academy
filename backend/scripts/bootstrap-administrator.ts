import { AppDataSource } from '../src/database/data-source';
import { AdministratorBootstrapService } from '../src/modules/identity/application/services/administrator-bootstrap.service';

function readOption(args: string[], name: string): string | undefined {
  const index = args.indexOf(name);
  if (index < 0) return undefined;
  const value = args[index + 1];
  if (!value || value.startsWith('--') || args.indexOf(name, index + 1) >= 0) {
    throw new Error(`Provide exactly one value for ${name}`);
  }
  return value;
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const allowedArgs = new Set([
    '--user-id',
    '--confirm-user-id',
    '--approval-reference',
    '--target',
    '--allow-existing-student',
    '--allow-production',
  ]);
  if (args.some((arg) => arg.startsWith('--') && !allowedArgs.has(arg))) {
    throw new Error('Unknown command option');
  }
  const userId = readOption(args, '--user-id');
  const confirmedUserId = readOption(args, '--confirm-user-id');
  const approvalReference = readOption(args, '--approval-reference');
  const confirmedTarget = readOption(args, '--target');
  if (
    !userId ||
    confirmedUserId !== userId ||
    !approvalReference?.trim() ||
    !confirmedTarget
  ) {
    throw new Error(
      'Provide the exact account twice, --target, --approval-reference, and explicit owner approval',
    );
  }
  if (!process.env.DATABASE_URL) {
    throw new Error('An explicit DATABASE_URL is required; the development fallback is disabled');
  }
  const databaseUrl = new URL(process.env.DATABASE_URL);
  const actualTarget = `${databaseUrl.host}${databaseUrl.pathname}`;
  if (confirmedTarget !== actualTarget) {
    throw new Error('The confirmed database target does not match DATABASE_URL');
  }
  const localHosts = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);
  if (
    (!localHosts.has(databaseUrl.hostname) ||
      ['production', 'staging'].includes(process.env.NODE_ENV ?? '')) &&
    !args.includes('--allow-production')
  ) {
    throw new Error('Non-loopback, production, or staging targets require --allow-production');
  }

  await AppDataSource.initialize();
  try {
    const status = await new AdministratorBootstrapService(AppDataSource).bootstrap(
      userId,
      approvalReference,
      args.includes('--allow-existing-student'),
    );
    console.log(JSON.stringify({ status }));
  } finally {
    await AppDataSource.destroy();
  }
}

main().catch(() => {
  console.error('Administrator bootstrap failed; no credentials or connection details were logged.');
  process.exitCode = 1;
});
