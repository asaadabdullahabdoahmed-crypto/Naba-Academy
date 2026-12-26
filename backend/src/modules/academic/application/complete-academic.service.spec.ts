import { ForbiddenException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DataSource } from 'typeorm';
import { LibraryResourceEntity } from '../infrastructure/persistence/complete-academic.entity';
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

  it('lists only available resources and safely escapes search wildcards', async () => {
    const query = jest.fn().mockResolvedValue([{ id: 'resource-1', titleEn: 'Math book', status: 'available' }]);
    const service = new CompleteAcademicService(
      repo() as never, repo() as never, repo() as never, repo() as never,
      repo() as never, repo() as never, repo() as never, repo() as never,
      repo() as never, { query } as unknown as DataSource, config(true),
    );

    await expect(service.listAvailableLibraryResources('  50%_\\  ', activeStudent)).resolves.toEqual([
      { id: 'resource-1', titleEn: 'Math book', status: 'available' },
    ]);

    expect(query).toHaveBeenCalledWith(
      expect.stringContaining("WHERE status = 'available'"),
      ['50%_\\', '%50\\%\\_\\\\%'],
    );
    expect(query.mock.calls[0][0]).not.toContain('private_object_key');
  });

  it('lists reservation details only for the authenticated student and omits storage keys', async () => {
    const query = jest.fn().mockResolvedValue([{ id: 'reservation-1', titleEn: 'Math book' }]);
    const service = new CompleteAcademicService(
      repo() as never, repo() as never, repo() as never, repo() as never,
      repo() as never, repo() as never, repo() as never, repo() as never,
      repo() as never, { query } as unknown as DataSource, config(true),
    );

    await expect(service.listMyLibraryReservations(activeStudent)).resolves.toEqual([
      { id: 'reservation-1', titleEn: 'Math book' },
    ]);

    expect(query).toHaveBeenCalledWith(
      expect.stringContaining('WHERE reservation.student_user_id = $1'),
      [activeStudentId],
    );
    expect(query.mock.calls[0][0]).not.toContain('private_object_key');
  });

  it('creates an available library catalog record and writes an audit event', async () => {
    const resources = repo();
    resources.create.mockImplementation((input) => input);
    resources.save.mockImplementation(async (resource) => ({ id: 'resource-1', ...resource }));
    const query = jest.fn().mockResolvedValue([]);
    const service = new CompleteAcademicService(
      repo() as never, repo() as never, repo() as never, repo() as never,
      repo() as never, repo() as never, resources as never, repo() as never,
      repo() as never, { query } as unknown as DataSource, config(true),
    );

    await expect(
      service.createLibraryResourceForAdministration(
        ' كتاب ',
        ' Book ',
        ' book ',
        ' 9780000000000 ',
        activeStudent,
      ),
    ).resolves.toEqual({
      id: 'resource-1',
      titleAr: 'كتاب',
      titleEn: 'Book',
      resourceType: 'book',
      isbn: '9780000000000',
      status: 'available',
    });

    expect(resources.create).toHaveBeenCalledWith({
      titleAr: 'كتاب',
      titleEn: 'Book',
      resourceType: 'book',
      isbn: '9780000000000',
      privateObjectKey: null,
      status: 'available',
    });
    expect(query).toHaveBeenCalledWith(
      expect.stringContaining('complete_academic_audit_events'),
      [activeStudentId, 'LIBRARY_RESOURCE_CREATED', 'library_resource', 'resource-1', '{"resourceType":"book"}'],
    );
  });

  it('searches the administration directory across names and email and filters active student roles', async () => {
    const query = jest.fn().mockResolvedValue([]);
    const service = new CompleteAcademicService(
      repo() as never, repo() as never, repo() as never, repo() as never,
      repo() as never, repo() as never, repo() as never, repo() as never,
      repo() as never, { query } as unknown as DataSource, config(true),
    );
    await expect(service.listUsersForAdministration(activeStudent, { search: '  student@example.test  ', role: 'student' })).resolves.toEqual([]);
    expect(query).toHaveBeenCalledWith(expect.stringContaining('sr.code=$2'), ['student@example.test', 'student']);
    expect(query.mock.calls[0][0]).toContain('LIMIT 100');
  });

  it('returns an administrative account with active roles and reports missing accounts', async () => {
    const account = {
      id: 'account-1',
      email: 'person@example.edu',
      accountStatus: 'active',
      emailVerifiedAt: new Date('2026-01-01T00:00:00Z'),
      roles: [{ code: 'student', nameEn: 'Student', nameAr: 'طالب', scopeType: 'global', scopeId: null }],
    };
    const query = jest.fn().mockResolvedValueOnce([account]).mockResolvedValueOnce([]);
    const service = new CompleteAcademicService(
      repo() as never, repo() as never, repo() as never, repo() as never,
      repo() as never, repo() as never, repo() as never, repo() as never,
      repo() as never, { query } as unknown as DataSource, config(true),
    );

    await expect(service.getUserForAdministration(account.id, activeStudent)).resolves.toEqual(account);
    expect(query).toHaveBeenNthCalledWith(1, expect.stringContaining('WHERE u.id=$1'), [account.id]);
    expect(query.mock.calls[0][0]).not.toContain('national_id');
    await expect(service.getUserForAdministration('missing-account', activeStudent)).rejects.toThrow('User account not found.');
  });

  it('updates account status transactionally and records the administrative audit event', async () => {
    const manager = { query: jest.fn().mockResolvedValueOnce([{ id: 'account-1' }]).mockResolvedValueOnce([]) };
    const transaction = jest.fn((callback: (entityManager: typeof manager) => unknown) => callback(manager));
    const service = new CompleteAcademicService(
      repo() as never, repo() as never, repo() as never, repo() as never,
      repo() as never, repo() as never, repo() as never, repo() as never,
      repo() as never, { transaction } as unknown as DataSource, config(true),
    );

    await expect(service.setUserAccountStatus('account-1', 'disabled', activeStudent)).resolves.toEqual({
      id: 'account-1',
      accountStatus: 'disabled',
    });
    expect(transaction).toHaveBeenCalledTimes(1);
    expect(manager.query.mock.calls[1][0]).toContain('USER_ACCOUNT_STATUS_UPDATED');
  });

  it('assigns and revokes existing role scopes with audit records', async () => {
    const manager = {
      query: jest.fn()
        .mockResolvedValueOnce([{ id: 'role-1' }])
        .mockResolvedValueOnce([{ id: 'account-1' }])
      .mockResolvedValueOnce([{ id: 'department-1' }])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([{ id: 'assignment-1' }])
        .mockResolvedValueOnce([]),
    };
    const transaction = jest.fn((callback: (entityManager: typeof manager) => unknown) => callback(manager));
    const service = new CompleteAcademicService(
      repo() as never, repo() as never, repo() as never, repo() as never,
      repo() as never, repo() as never, repo() as never, repo() as never,
      repo() as never, { transaction } as unknown as DataSource, config(true),
    );

    await expect(service.assignUserRole('account-1', 'instructor', 'department', 'department-1', activeStudent))
      .resolves.toEqual({ id: 'account-1', roleCode: 'instructor', scopeType: 'department', scopeId: 'department-1' });
    await expect(service.revokeUserRole('account-1', 'instructor', 'department', 'department-1', activeStudent))
      .resolves.toEqual({ id: 'account-1', roleCode: 'instructor', scopeType: 'department', scopeId: 'department-1', revoked: true });
    expect(manager.query.mock.calls.some(([sql]) => sql.includes('USER_ROLE_ASSIGNED'))).toBe(true);
    expect(manager.query.mock.calls.some(([sql]) => sql.includes('USER_ROLE_REVOKED'))).toBe(true);
  });


  it.each([
    ['department', 'departments'],
    ['program', 'academic_programs'],
  ] as const)('rejects nonexistent academic role scope: %s', async (scopeType, table) => {
    const manager = {
      query: jest.fn()
        .mockResolvedValueOnce([{ id: 'role-1' }])
        .mockResolvedValueOnce([{ id: 'account-1' }])
        .mockResolvedValueOnce([]),
    };

    const transaction = jest.fn(
      (callback: (entityManager: typeof manager) => unknown) =>
        callback(manager)
    );

    const service = new CompleteAcademicService(
      repo() as never, repo() as never, repo() as never,
      repo() as never, repo() as never, repo() as never,
      repo() as never, repo() as never, repo() as never,
      { transaction } as unknown as DataSource,
      config(true),
    );

    await expect(
      service.assignUserRole(
        'account-1',
        'student',
        scopeType,
        'missing-scope',
        activeStudent,
      ),
    ).rejects.toThrow('Academic role scope does not exist.');

    expect(manager.query).toHaveBeenCalledWith(
      expect.stringContaining(`FROM ${table}`),
      ['missing-scope'],
    );

    expect(manager.query).toHaveBeenCalledTimes(3);

    expect(
      manager.query.mock.calls.some(
        ([sql]) => /INSERT INTO/i.test(sql)
      ),
    ).toBe(false);
  });


  it.each([
    ['system_admin', 'department'],
    ['system_admin', 'program'],
    ['department_head', 'global'],
    ['department_head', 'program'],
    ['instructor', 'global'],
    ['instructor', 'program'],
    ['instructor', 'course_offering'],
    ['student', 'course_offering'],
  ] as const)('rejects incompatible role scope: %s / %s', async (roleCode, scopeType) => {
    const transaction = jest.fn();

    const service = new CompleteAcademicService(
      repo() as never, repo() as never, repo() as never,
      repo() as never, repo() as never, repo() as never,
      repo() as never, repo() as never, repo() as never,
      { transaction } as unknown as DataSource,
      config(true),
    );

    await expect(
      service.assignUserRole(
        'account-1',
        roleCode,
        scopeType,
        scopeType === 'global' ? null : 'scope-1',
        activeStudent,
      ),
    ).rejects.toThrow(
      'Role is incompatible with the selected scope.'
    );

    expect(transaction).not.toHaveBeenCalled();
  });

  it('returns persisted role permissions for the administrative matrix', async () => {
    const permissions = [{ roleCode: 'instructor', permissions: [{ code: 'academic.lessons.manage' }] }];
    const query = jest.fn().mockResolvedValue(permissions);
    const service = new CompleteAcademicService(
      repo() as never, repo() as never, repo() as never, repo() as never,
      repo() as never, repo() as never, repo() as never, repo() as never,
      repo() as never, { query } as unknown as DataSource, config(true),
    );

    await expect(service.listRolePermissions()).resolves.toEqual(permissions);
    expect(query).toHaveBeenCalledWith(expect.stringContaining('FROM roles r'));
  });

  it('lists admission decisions without selecting national identifiers', async () => {
    const query = jest.fn().mockResolvedValue([{ id: 'application-1', email: 'applicant@example.edu', status: 'submitted' }]);
    const service = new CompleteAcademicService(
      repo() as never, repo() as never, repo() as never, repo() as never,
      repo() as never, repo() as never, repo() as never, repo() as never,
      repo() as never, { query } as unknown as DataSource, config(true),
    );

    await expect(service.listAdmissions()).resolves.toEqual([
      { id: 'application-1', email: 'applicant@example.edu', status: 'submitted' },
    ]);
    expect(query).toHaveBeenCalledWith(expect.stringContaining('FROM admission_applications'), [100]);
    expect(query.mock.calls[0][0]).not.toContain('national_id');
  });

  it('lists finance ledger entries with a bounded query', async () => {
    const query = jest.fn().mockResolvedValue([{ id: 'entry-1', entryType: 'charge', amountMinor: '500' }]);
    const service = new CompleteAcademicService(
      repo() as never, repo() as never, repo() as never, repo() as never,
      repo() as never, repo() as never, repo() as never, repo() as never,
      repo() as never, { query } as unknown as DataSource, config(true),
    );

    await expect(service.listFinance()).resolves.toEqual([
      { id: 'entry-1', entryType: 'charge', amountMinor: '500' },
    ]);
    expect(query).toHaveBeenCalledWith(expect.stringContaining('FROM finance_ledger_entries'), [100]);
  });

  it('serializes library reservations and records the audit event in the same transaction', async () => {
    const resource = { id: 'resource-1', status: 'available' };
    const resourceRepository = {
      findOne: jest.fn().mockResolvedValue(resource),
      save: jest.fn().mockResolvedValue(resource),
    };
    const reservation = { id: 'reservation-1' };
    const reservationRepository = {
      create: jest.fn((input) => input),
      save: jest.fn().mockResolvedValue(reservation),
    };
    const manager = {
      getRepository: jest.fn((entity: unknown) =>
        entity === LibraryResourceEntity ? resourceRepository : reservationRepository,
      ),
      query: jest.fn().mockResolvedValue([]),
    };
    const transaction = jest.fn((callback: (entityManager: typeof manager) => unknown) => callback(manager));
    const service = new CompleteAcademicService(
      repo() as never, repo() as never, repo() as never, repo() as never,
      repo() as never, repo() as never, repo() as never, repo() as never,
      repo() as never, { transaction } as unknown as DataSource, config(true),
    );

    await expect(service.reserveResource('resource-1', activeStudent)).resolves.toBe(reservation);
    expect(resourceRepository.findOne).toHaveBeenCalledWith({
      where: { id: 'resource-1' },
      lock: { mode: 'pessimistic_write' },
    });
    expect(resourceRepository.save).toHaveBeenCalledWith({ id: 'resource-1', status: 'reserved' });
    expect(reservationRepository.save).toHaveBeenCalled();
    expect(manager.query).toHaveBeenCalledWith(
      expect.stringContaining('complete_academic_audit_events'),
      [activeStudentId, 'LIBRARY_RESERVED', 'library_reservation', 'reservation-1', '{"resourceId":"resource-1"}'],
    );
    expect(transaction).toHaveBeenCalledTimes(1);
  });

  it('rejects a reservation for an unavailable resource without writing a reservation', async () => {
    const resourceRepository = { findOne: jest.fn().mockResolvedValue({ id: 'resource-1', status: 'reserved' }) };
    const reservationRepository = { create: jest.fn(), save: jest.fn() };
    const manager = {
      getRepository: jest.fn((entity: unknown) =>
        entity === LibraryResourceEntity ? resourceRepository : reservationRepository,
      ),
      query: jest.fn(),
    };
    const service = new CompleteAcademicService(
      repo() as never, repo() as never, repo() as never, repo() as never,
      repo() as never, repo() as never, repo() as never, repo() as never,
      repo() as never,
      { transaction: (callback: (entityManager: typeof manager) => unknown) => callback(manager) } as unknown as DataSource,
      config(true),
    );

    await expect(service.reserveResource('resource-1', activeStudent)).rejects.toThrow('Library resource is unavailable.');
    expect(reservationRepository.save).not.toHaveBeenCalled();
    expect(manager.query).not.toHaveBeenCalled();
  });
});
