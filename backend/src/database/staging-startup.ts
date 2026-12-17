import {
  createServer,
  IncomingMessage,
  ServerResponse,
} from 'node:http';
import { runStagingMigrations } from './run-staging-migrations';
import { runStagingPreflight } from './staging-preflight';
import { initializeStagingAuthentication } from './staging-auth-initializer';
import { initializeStagingFixtures } from './staging-fixture-initializer';
import { formatSafeStartupError } from './safe-startup-error';

import { runStagingGrantDryRun } from "./staging-grant-provisioner";

export type StagingStartupMode =
  | "provision-grants-dry-run"
  | 'application'
  | 'preflight'
  | 'migrate'
  | 'initialize-auth-dry-run'
  | 'initialize-auth-apply'
  | 'initialize-fixtures-dry-run'
  | 'initialize-fixtures-apply';

const STAGING_STARTUP_MODES: readonly StagingStartupMode[] = [
  "provision-grants-dry-run",
  'application',
  'preflight',
  'migrate',
  'initialize-auth-dry-run',
  'initialize-auth-apply',
  'initialize-fixtures-dry-run',
  'initialize-fixtures-apply',
];

const STAGING_STARTUP_MODE_MAP: Readonly<Record<string, StagingStartupMode>> = {
  "provision-grants-dry-run": "provision-grants-dry-run",
  application: 'application',
  preflight: 'preflight',
  migrate: 'migrate',
  'initialize-auth-dry-run': 'initialize-auth-dry-run',
  'initialize-auth-apply': 'initialize-auth-apply',
  'initialize-fixtures-dry-run': 'initialize-fixtures-dry-run',
  'initialize-fixtures-apply': 'initialize-fixtures-apply',
};

export function resolveStagingStartupMode(
  value: string | undefined,
): StagingStartupMode {
  if (value && STAGING_STARTUP_MODE_MAP[value]) {
    return STAGING_STARTUP_MODE_MAP[value];
  }
  throw new Error(
    `STAGING_STARTUP_MODE must be one of: ${STAGING_STARTUP_MODES.join(', ')}.`,
  );
}

export function handleStagingRestrictedRequest(
  request: IncomingMessage,
  response: ServerResponse,
): void {
  response.setHeader('Cache-Control', 'no-store');
  if (request.method === 'GET' && request.url?.split('?')[0] === '/health') {
    response.statusCode = 200;
    response.setHeader('Content-Type', 'application/json');
    response.end('{"status":"ok"}');
    return;
  }

  response.statusCode = 503;
  response.end();
}

async function serveRestrictedMode(): Promise<void> {
  const port = process.env.PORT ? Number(process.env.PORT) : 4000;
  const server = createServer(handleStagingRestrictedRequest);
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '0.0.0.0', () => {
      server.removeListener('error', reject);
      resolve();
    });
  });
  console.info(
    'Staging operation completed; restricted mode is active and the application API is disabled.',
  );
}

export async function runStagingStartup(
  mode: StagingStartupMode,
): Promise<void> {
  switch (mode) {
    case "provision-grants-dry-run":
      await runStagingGrantDryRun();
      break;
    case 'preflight':
      await runStagingPreflight();
      break;
    case 'migrate':
      await runStagingMigrations();
      break;
    case 'initialize-auth-dry-run':
      await initializeStagingAuthentication([]);
      break;
    case 'initialize-auth-apply':
      await initializeStagingAuthentication(['--apply']);
      break;
    case 'initialize-fixtures-dry-run':
      await initializeStagingFixtures([]);
      break;
    case 'initialize-fixtures-apply':
      await initializeStagingFixtures(['--apply']);
      break;
    case 'application':
      await import('../main');
      return;
  }

  await serveRestrictedMode();
}

if (require.main === module) {
  try {
    const mode = resolveStagingStartupMode(process.env.STAGING_STARTUP_MODE);
    void runStagingStartup(mode).catch((error: unknown) => {
      console.error(
        'Staging startup operation failed; API startup is blocked:',
        formatSafeStartupError(error),
      );
      process.exitCode = 1;
    });
  } catch (error) {
    console.error(
      'Staging startup configuration is invalid; API startup is blocked:',
      formatSafeStartupError(error),
    );
    process.exitCode = 1;
  }
}
