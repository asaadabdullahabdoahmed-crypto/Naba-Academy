import {DataSource} from 'typeorm';
import {AssessmentService} from '../application/assessment.service';
import {SessionService} from '../../identity/application/services/session.service';
import {ProctoringGateway} from './proctoring.gateway';
describe('Proctoring transport configuration',()=>{
 const original={secret:process.env.TURN_SHARED_SECRET,urls:process.env.TURN_URLS};
 afterEach(()=>{if(original.secret===undefined)delete process.env.TURN_SHARED_SECRET;else process.env.TURN_SHARED_SECRET=original.secret;if(original.urls===undefined)delete process.env.TURN_URLS;else process.env.TURN_URLS=original.urls;});
 const gateway=()=>new ProctoringGateway({} as SessionService,{} as AssessmentService,{} as DataSource);
 it('issues an authenticated one-use server-media ticket without a TURN service',()=>{
  delete process.env.TURN_SHARED_SECRET;delete process.env.TURN_URLS;
  const issued=gateway().issueTicket('isolated-test-session');
  expect(issued.transport).toBe('server');expect(issued.mediaTransport).toBe('websocket-v1');expect(issued.ticket).toMatch(/^[a-f0-9]{64}$/);
  expect(JSON.stringify(issued)).not.toContain('isolated-test-session');
  expect(new Date(issued.expiresAt).getTime()).toBeGreaterThan(Date.now());
 });
 it('does not require TURN settings for server-relayed media',()=>{
  process.env.TURN_SHARED_SECRET='test-secret';delete process.env.TURN_URLS;
  expect(gateway().issueTicket('test-session').mediaTransport).toBe('websocket-v1');
 });
});
