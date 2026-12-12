import { ServiceUnavailableException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { AssessmentService } from '../application/assessment.service';
import { SessionService } from '../../identity/application/services/session.service';
import { ProctoringGateway } from './proctoring.gateway';

describe('ProctoringGateway', () => {
  const originalTurnSecret = process.env.TURN_SHARED_SECRET;

  afterEach(() => {
    if (originalTurnSecret === undefined) {
      delete process.env.TURN_SHARED_SECRET;
    } else {
      process.env.TURN_SHARED_SECRET = originalTurnSecret;
    }
  });

  it('refuses to issue TURN credentials when no shared secret is configured', () => {
    delete process.env.TURN_SHARED_SECRET;
    const gateway = new ProctoringGateway(
      {} as SessionService,
      {} as AssessmentService,
      {} as DataSource,
    );

    expect(() => gateway.issueTicket('isolated-test-session')).toThrow(
      ServiceUnavailableException,
    );
  });
});
