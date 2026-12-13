import { Controller, Get } from '@nestjs/common';
import { HealthService } from './health.service';

export interface PublicHealthCheckResponse {
  status: 'ok' | 'degraded';
  service: 'naba-api';
  timestamp: string;
}

@Controller('health')
export class HealthController {
  constructor(private readonly healthService: HealthService) {}

  @Get()
  async getHealth(): Promise<PublicHealthCheckResponse> {
    const { status, service, timestamp } = await this.healthService.check();
    return { status, service, timestamp };
  }
}
