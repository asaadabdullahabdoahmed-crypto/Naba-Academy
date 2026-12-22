import { Environment, parseCorsOrigins } from './env.validation';

export interface AppConfig {
  nodeEnv: Environment;
  port: number;
  apiPrefix: string;
  corsOrigins: string[];
}

export interface DatabaseConfig {
  url?: string;
  ssl: boolean;
  sslRejectUnauthorized: boolean;
  poolMax: number;
  connectTimeoutMs: number;
}

export interface RedisConfig {
  url?: string;
  connectTimeoutMs: number;
  maxRetriesPerRequest: number;
}

export interface StorageConfig {
  endpoint?: string;
  region: string;
  bucket?: string;
  accessKey?: string;
  secretKey?: string;
  forcePathStyle: boolean;
  publicBaseUrl?: string;
}

export interface EmailConfig {
  resendApiKey?: string;
  resendFrom: string;
  smtpHost?: string;
  smtpPort: number;
  smtpUser?: string;
  smtpPass?: string;
  mailFrom: string;
  appUrl: string;
}

export interface AcademicCatalogConfig {
  readsEnabled: boolean;
}

export interface AcademicOperationsConfig {
  enabled: boolean;
}

export interface AssessmentConfig {
  enabled: boolean;
}

export interface AcademicWorkflowsConfig {
  enabled: boolean;
}

export interface CompleteAcademicConfig {
  enabled: boolean;
}

export interface Configuration {
  app: AppConfig;
  database: DatabaseConfig;
  redis: RedisConfig;
  storage: StorageConfig;
  email: EmailConfig;
  academicCatalog: AcademicCatalogConfig;
  academicOperations: AcademicOperationsConfig;
  assessment: AssessmentConfig;
  academicWorkflows: AcademicWorkflowsConfig;
  completeAcademic: CompleteAcademicConfig;
  academicStructure: { writesEnabled: boolean };
}

export default (): Configuration => {
  const nodeEnv = (process.env.NODE_ENV as Environment) || Environment.Development;
  const port = parseInt(process.env.PORT || '4000', 10);
  const apiPrefix = process.env.API_PREFIX || 'api/v1';
  const corsOrigins = parseCorsOrigins(process.env.CORS_ORIGINS, nodeEnv);

  const databaseUrl = process.env.DATABASE_URL;
  const databaseSsl = process.env.DATABASE_SSL === 'true';
  const databaseSslRejectUnauthorized = process.env.DATABASE_SSL_REJECT_UNAUTHORIZED === 'true';
  const databasePoolMax = parseInt(process.env.DATABASE_POOL_MAX || '10', 10);
  const databaseConnectTimeoutMs = parseInt(process.env.DATABASE_CONNECT_TIMEOUT_MS || '10000', 10);

  const redisUrl = process.env.REDIS_URL;
  const redisConnectTimeoutMs = parseInt(process.env.REDIS_CONNECT_TIMEOUT_MS || '10000', 10);
  const redisMaxRetriesPerRequest = parseInt(process.env.REDIS_MAX_RETRIES_PER_REQUEST || '3', 10);

  const storageEndpoint = process.env.OBJECT_STORAGE_ENDPOINT;
  const storageRegion = process.env.OBJECT_STORAGE_REGION || 'us-east-1';
  const storageBucket = process.env.OBJECT_STORAGE_BUCKET;
  const storageAccessKey = process.env.OBJECT_STORAGE_ACCESS_KEY;
  const storageSecretKey = process.env.OBJECT_STORAGE_SECRET_KEY;
  const storageForcePathStyle = process.env.OBJECT_STORAGE_FORCE_PATH_STYLE === 'true';
  const storagePublicBaseUrl = process.env.OBJECT_STORAGE_PUBLIC_BASE_URL;

  return {
    app: {
      nodeEnv,
      port,
      apiPrefix,
      corsOrigins,
    },
    database: {
      url: databaseUrl,
      ssl: databaseSsl,
      sslRejectUnauthorized: databaseSslRejectUnauthorized,
      poolMax: databasePoolMax,
      connectTimeoutMs: databaseConnectTimeoutMs,
    },
    redis: {
      url: redisUrl,
      connectTimeoutMs: redisConnectTimeoutMs,
      maxRetriesPerRequest: redisMaxRetriesPerRequest,
    },
    storage: {
      endpoint: storageEndpoint,
      region: storageRegion,
      bucket: storageBucket,
      accessKey: storageAccessKey,
      secretKey: storageSecretKey,
      forcePathStyle: storageForcePathStyle,
      publicBaseUrl: storagePublicBaseUrl,
    },
    email: {
      resendApiKey: process.env.RESEND_API_KEY,
      resendFrom:
        process.env.RESEND_FROM ||
        (nodeEnv === Environment.Production
          ? ''
          : 'Naba Academy <onboarding@resend.dev>'),
      smtpHost: process.env.SMTP_HOST,
      smtpPort: parseInt(process.env.SMTP_PORT || '587', 10),
      smtpUser: process.env.SMTP_USER,
      mailFrom:
        process.env.MAIL_FROM ||
        (nodeEnv === Environment.Production
          ? ''
          : 'Naba Academy Dev <dev@localhost>'),
      appUrl: (
        process.env.APP_URL ||
        process.env.FRONTEND_BASE_URL ||
        'https://naba-academy-frontend.onrender.com'
      ).replace(/\/+$/, ''),
    },
    academicCatalog: {
      readsEnabled: process.env.ACADEMIC_CATALOG_READS_ENABLED === 'true',
    },
    academicOperations: {
      enabled: process.env.ACADEMIC_OPERATIONS_ENABLED === 'true',
    },
    assessment: {
      enabled: process.env.ASSESSMENTS_ENABLED === 'true',
    },
    academicWorkflows: {
      enabled: process.env.ACADEMIC_WORKFLOWS_ENABLED === 'true',
    },
    academicStructure: {
      writesEnabled: process.env.ACADEMIC_STRUCTURE_WRITES_ENABLED === 'true',
    },
    completeAcademic: {
      enabled: process.env.COMPLETE_ACADEMIC_ENABLED === 'true',
    },
  };
};
