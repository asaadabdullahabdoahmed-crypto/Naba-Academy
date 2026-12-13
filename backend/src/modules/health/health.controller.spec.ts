import { Test, TestingModule } from '@nestjs/testing';
import { HealthController } from './health.controller';
import { HealthService } from './health.service';
import { DatabaseHealthService } from '../../database/database-health.service';
import { RedisHealthService } from '../../infrastructure/redis/redis-health.service';
import { S3StorageService } from '../../infrastructure/storage/s3-storage.service';

describe('HealthController', () => {
  let controller: HealthController;
  let service: HealthService;
  let dbHealthService: DatabaseHealthService;
  let redisHealthService: RedisHealthService;
  let storageService: S3StorageService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [HealthController],
      providers: [
        HealthService,
        {
          provide: DatabaseHealthService,
          useValue: {
            check: jest.fn().mockResolvedValue('up'),
          },
        },
        {
          provide: RedisHealthService,
          useValue: {
            check: jest.fn().mockResolvedValue('up'),
          },
        },
        {
          provide: S3StorageService,
          useValue: {
            checkHealth: jest.fn().mockResolvedValue('unconfigured'),
          },
        },
      ],
    }).compile();

    controller = module.get<HealthController>(HealthController);
    service = module.get<HealthService>(HealthService);
    dbHealthService = module.get<DatabaseHealthService>(DatabaseHealthService);
    redisHealthService = module.get<RedisHealthService>(RedisHealthService);
    storageService = module.get<S3StorageService>(S3StorageService);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
    expect(service).toBeDefined();
    expect(dbHealthService).toBeDefined();
    expect(redisHealthService).toBeDefined();
    expect(storageService).toBeDefined();
  });

  it('should be healthy when PostgreSQL is up and optional services are unconfigured', async () => {
    jest.spyOn(redisHealthService, 'check').mockResolvedValueOnce('unconfigured');
    const result = await controller.getHealth();
    expect(result).toBeDefined();
    expect(result.status).toBe('ok');
    expect(result.service).toBe('naba-api');
    expect(typeof result.timestamp).toBe('string');
    expect(new Date(result.timestamp).getTime()).not.toBeNaN();
    expect(result).not.toHaveProperty('dependencies');
  });

  it('returns degraded status without exposing individual dependency state', async () => {
    jest.spyOn(dbHealthService, 'check').mockResolvedValueOnce('down');
    const result = await controller.getHealth();
    expect(result.status).toBe('degraded');
    expect(Object.keys(result).sort()).toEqual(['service', 'status', 'timestamp']);
  });

  it('does not expose database, cache, storage diagnostics, credentials, or connection details', async () => {
    const result = await controller.getHealth();
    const serialized = JSON.stringify(result);
    expect(Object.keys(result).sort()).toEqual(['service', 'status', 'timestamp']);
    expect(serialized).not.toMatch(/database|redis|storage|dependencies/i);
    expect(serialized).not.toMatch(/redis:\/\//i);
    expect(serialized).not.toMatch(/postgres:\/\//i);
    expect(serialized).not.toMatch(/password/i);
    expect(serialized).not.toMatch(/secret/i);
    expect(serialized).not.toMatch(/token/i);
    expect(serialized).not.toMatch(/localhost/i);
    expect(serialized).not.toMatch(/127\.0\.0\.1/i);
    expect(serialized).not.toMatch(/stack/i);
  });
});

