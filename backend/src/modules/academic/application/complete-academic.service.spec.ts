import { ForbiddenException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CompleteAcademicService } from './complete-academic.service';

describe('CompleteAcademicService', () => {
  const repo = () => ({ find: jest.fn(), findOne: jest.fn(), findOneBy: jest.fn(), create: jest.fn(), save: jest.fn(), count: jest.fn() });
  const dataSource = { query: jest.fn(), getRepository: jest.fn() } as never;
  const config = (enabled: boolean) => ({ get: jest.fn().mockReturnValue(enabled) }) as unknown as ConfigService;
  const activeStudentId = '10000000-0000-4000-8000-000000000002';
  const activeStudent = { id: activeStudentId, accountStatus: 'active', emailVerifiedAt: new Date() } as never;

  it('fails closed when complete academic modules are disabled', async () => {
    const service = new CompleteAcademicService(
      repo() as never, repo() as never, repo() as never, repo() as never,
      repo() as never, repo() as never, repo() as never, repo() as never,
      repo() as never, dataSource, config(false),
    );
    await expect(service.requestDocument('transcript', activeStudent)).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('requires an active verified identity for student operations', async () => {
    const service = new CompleteAcademicService(
      repo() as never, repo() as never, repo() as never, repo() as never,
      repo() as never, repo() as never, repo() as never, repo() as never,
      repo() as never, dataSource, config(true),
    );
    await expect(service.requestDocument('transcript', { id: 'student', accountStatus: 'pending_verification', emailVerifiedAt: null } as never))
      .rejects.toBeInstanceOf(ForbiddenException);
  });

  it('calculates a student finance balance from active ledger entries', async () => {
    const finance = repo();
    finance.find.mockResolvedValue([
      { amountMinor: '10000', entryType: 'charge', voidedAt: null, currency: 'SAR' },
      { amountMinor: '2500', entryType: 'payment', voidedAt: null, currency: 'SAR' },
      { amountMinor: '9999', entryType: 'charge', voidedAt: new Date(), currency: 'SAR' },
    ]);
    const service = new CompleteAcademicService(
      repo() as never, finance as never, repo() as never, repo() as never,
      repo() as never, repo() as never, repo() as never, repo() as never,
      repo() as never, dataSource, config(true),
    );
    await expect(service.getFinanceBalance(activeStudentId, activeStudent)).resolves.toEqual({
      studentUserId: activeStudentId,
      balanceMinor: 7500,
      currency: 'SAR',
    });
  });
});
