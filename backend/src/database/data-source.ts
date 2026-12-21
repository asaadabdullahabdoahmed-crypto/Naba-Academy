import 'reflect-metadata';
import { DataSource } from 'typeorm';
import * as dotenv from 'dotenv';
import * as path from 'path';
import { requiresVerifiedDatabaseTls } from '../config/env.validation';
import { removeDatabaseUrlTlsOverrides } from './database.config';

// Load environment variables for TypeORM CLI migration operations
dotenv.config({ path: path.resolve(process.cwd(), '.env') });

const isProduction = process.env.NODE_ENV === 'production';
const isStaging = process.env.NODE_ENV === 'staging';
const isDevelopment = process.env.NODE_ENV === 'development';
const databaseUrl = process.env.DATABASE_URL;
const developmentDatabaseUrl =
  'postgresql://naba_user:change_me@localhost:5432/naba_academy';
const connectionUrl =
  databaseUrl || (isDevelopment ? developmentDatabaseUrl : undefined);
const useVerifiedTls =
  process.env.DATABASE_SSL === 'true' &&
  process.env.DATABASE_SSL_REJECT_UNAUTHORIZED === 'true';

if (!databaseUrl && !isDevelopment) {
  throw new Error(
    '[DataSourceError] DATABASE_URL is required for TypeORM CLI operations in non-development environments',
  );
}

const verifiedTlsRequired = requiresVerifiedDatabaseTls(
  process.env.NODE_ENV,
  connectionUrl,
);
const tlsRequirementContext =
  isProduction || isStaging
    ? `in ${process.env.NODE_ENV} environment`
    : 'for non-loopback database connections';

if (verifiedTlsRequired && process.env.DATABASE_SSL !== 'true') {
  throw new Error(
    `[DataSourceError] DATABASE_SSL=true is required ${tlsRequirementContext}`,
  );
}

if (
  verifiedTlsRequired &&
  process.env.DATABASE_SSL_REJECT_UNAUTHORIZED !== 'true'
) {
  throw new Error(
    `[DataSourceError] DATABASE_SSL_REJECT_UNAUTHORIZED=true is required ${tlsRequirementContext}`,
  );
}

/**
 * Authoritative TypeORM CLI DataSource instance.
 *
 * Used exclusively by TypeORM CLI commands:
 * - migration:run
 * - migration:revert
 * - migration:generate
 * - migration:show
 *
 * Safety Invariants:
 * - synchronize: false (Strictly enforced)
 * - dropSchema: false (Strictly enforced)
 */
export const AppDataSource = new DataSource({
  type: 'postgres',
  url: useVerifiedTls
    ? removeDatabaseUrlTlsOverrides(connectionUrl)
    : connectionUrl,
  ssl:
    process.env.DATABASE_SSL === 'true'
      ? {
          rejectUnauthorized: process.env.DATABASE_SSL_REJECT_UNAUTHORIZED === 'true',
        }
      : false,
  extra: {
    max: parseInt(process.env.DATABASE_POOL_MAX || '10', 10),
    connectionTimeoutMillis: parseInt(process.env.DATABASE_CONNECT_TIMEOUT_MS || '10000', 10),
  },
  synchronize: false,
  dropSchema: false,
  entities: [path.join(__dirname, '../**/*.entity{.ts,.js}')],
  migrations: [path.join(__dirname, 'migrations/[0-9]*-*{.ts,.js}')],
  migrationsTableName: 'typeorm_migrations',
  logging: isProduction ? ['error', 'warn'] : ['error', 'warn', 'migration'],
});

