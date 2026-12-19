import { readFile } from 'node:fs/promises';
import { AppDataSource } from '../src/database/data-source';
import { RolePermissionProvisioningService } from '../src/modules/identity/application/services/role-permission-provisioning.service';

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
    '--apply',
    '--matrix',
    '--target',
    '--allow-production',
  ]);
  if (args.some((arg) => arg.startsWith('--') && !allowedArgs.has(arg))) {
    throw new Error('Unknown command option');
  }
  if (!args.includes('--apply')) {
    throw new Error('Refusing to write without the explicit --apply option');
  }
  const matrixPath = readOption(args, '--matrix');
  const confirmedTarget = readOption(args, '--target');
  if (!matrixPath) throw new Error('An approved matrix file is required with --matrix');
  if (!confirmedTarget) throw new Error('Confirm the exact database host and name with --target');
  const parsedMatrix: unknown = JSON.parse(await readFile(matrixPath, 'utf8'));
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
    const result = await new RolePermissionProvisioningService(AppDataSource).provision(parsedMatrix);
    console.log(JSON.stringify(result));
  } finally {
    await AppDataSource.destroy();
  }
}

main().catch(() => {
  console.error('Permission provisioning failed; no credentials or connection details were logged.');
  process.exitCode = 1;
});
