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
