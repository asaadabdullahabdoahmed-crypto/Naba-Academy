import { ForbiddenException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DataSource } from 'typeorm';
import { CompleteAcademicService } from './complete-academic.service';

describe('Instructor teaching policy approval', () => {
  const actor = { id: 'administrator', accountStatus: 'active', emailVerifiedAt: new Date() };
  const codes = ['academic.sections.read','academic.sections.manage','academic.assessments.manage','academic.grades.manage'];
  const query = jest.fn();
  const transaction = jest.fn(callback => callback({ query }));
  const service = new CompleteAcademicService({} as never, {} as never, {} as never, {} as never, {} as never, {} as never,
    {} as never, {} as never, {} as never, { transaction } as unknown as DataSource,
    { get: () => true } as unknown as ConfigService);
  beforeEach(() => {
    jest.clearAllMocks();
    query.mockImplementation(async (sql: string) => {
      if (sql.includes('SELECT ura.id')) return [{ id: 'admin-assignment' }];
      if (sql.includes('SELECT id FROM roles')) return [{ id: 'instructor-role' }];
      if (sql.includes('SELECT id,code')) return codes.map(code => ({ id: code, code }));
      if (sql.includes('INSERT INTO role_permissions')) return [{ role_id: 'instructor-role' }];
      return [];
    });
  });
  it('grants only the fixed teaching permissions and audits in the same transaction', async () => {
    expect(await service.enableInstructorTeaching('instructor-teaching-v1', actor as never)).toEqual({ added: 4, alreadyPresent: 0 });
    const inserts = query.mock.calls.filter(([sql]) => sql.includes('INSERT INTO role_permissions'));
    expect(inserts.map(([, parameters]) => parameters[1])).toEqual(codes);
    expect(inserts.every(([, parameters]) => parameters[2] === 'UI:administrator:instructor-teaching-v1')).toBe(true);
    expect(query.mock.calls.at(-1)?.[1]).toEqual(expect.arrayContaining(['INSTRUCTOR_TEACHING_PERMISSIONS_APPROVED']));
  });
  it('rejects non-global administrators before any write', async () => {
    query.mockResolvedValue([]);
    await expect(service.enableInstructorTeaching('instructor-teaching-v1', actor as never)).rejects.toBeInstanceOf(ForbiddenException);
    expect(query).toHaveBeenCalledTimes(1);
  });
  it('rejects unknown policies before starting a transaction', async () => {
    await expect(service.enableInstructorTeaching('grant-everything', actor as never)).rejects.toThrow('Unknown permission policy');
    expect(transaction).not.toHaveBeenCalled();
  });
  it('fails before writes if permission definitions are missing', async () => {
    query.mockImplementation(async (sql: string) => sql.includes('SELECT ura.id') ? [{ id: 'admin' }] : sql.includes('SELECT id FROM roles') ? [{ id: 'role' }] : []);
    await expect(service.enableInstructorTeaching('instructor-teaching-v1', actor as never)).rejects.toThrow('definitions are missing');
    expect(query.mock.calls.some(([sql]) => sql.includes('INSERT'))).toBe(false);
  });
  it('does not replace existing grants', async () => {
    query.mockImplementation(async (sql: string) => sql.includes('SELECT ura.id') ? [{ id: 'admin' }] : sql.includes('SELECT id FROM roles') ? [{ id: 'role' }] : sql.includes('SELECT id,code') ? codes.map(code => ({ id: code, code })) : []);
    expect(await service.enableInstructorTeaching('instructor-teaching-v1', actor as never)).toEqual({ added: 0, alreadyPresent: 4 });
    expect(query.mock.calls.filter(([sql]) => sql.includes('INSERT INTO role_permissions')).every(([sql]) => sql.includes('DO NOTHING'))).toBe(true);
  });
});
