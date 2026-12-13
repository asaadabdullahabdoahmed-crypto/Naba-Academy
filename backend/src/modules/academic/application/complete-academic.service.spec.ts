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

  it('requires the document owner program department scope before returning verification data', async () => {
    const documents = repo();
    documents.findOne.mockResolvedValue({
      studentUserId: activeStudentId,
      verificationCode: 'NABA-CODE',
      documentType: 'transcript',
      issuedAt: new Date(),
      status: 'issued',
    });
    const authorization = {
      assertScopedPermission: jest.fn().mockResolvedValue(undefined),
    };
    const source = { query: jest.fn().mockResolvedValue([{ departmentId: 'department-a' }]) };
    const service = new CompleteAcademicService(
      repo() as never, repo() as never, documents as never, repo() as never,
      repo() as never, repo() as never, repo() as never, repo() as never,
      repo() as never, source as never, config(true), authorization as never,
    );

    await expect(service.verifyDocument('naba-code', activeStudent)).resolves.toMatchObject({
      status: 'issued',
      documentType: 'transcript',
    });
    expect(authorization.assertScopedPermission).toHaveBeenCalledWith(
      activeStudent,
      {
        permissionCode: 'academic.documents.manage',
        roleCodes: ['department_head', 'system_admin'],
        scopeType: 'department',
        scopeId: 'department-a',
      },
    );
  });

  it('requires a global system administrator and explicit permission to create institution-wide surveys', async () => {
    const surveys = repo();
    surveys.create.mockImplementation((input) => input);
    surveys.save.mockResolvedValue({ id: 'survey-1' });
    const authorization = {
      assertGlobalPermission: jest.fn().mockResolvedValue(undefined),
    };
    const source = { query: jest.fn().mockResolvedValue([]) };
    const service = new CompleteAcademicService(
      repo() as never, repo() as never, repo() as never, repo() as never,
      surveys as never, repo() as never, repo() as never, repo() as never,
      repo() as never, source as never, config(true), authorization as never,
    );

    await expect(
      service.openSurvey('سؤال', 'Survey', 'course', undefined, activeStudent),
    ).resolves.toEqual({ id: 'survey-1' });
    expect(authorization.assertGlobalPermission).toHaveBeenCalledWith(
      activeStudent,
      {
        permissionCode: 'academic.support.manage',
        roleCodes: ['system_admin'],
      },
    );
  });
});
