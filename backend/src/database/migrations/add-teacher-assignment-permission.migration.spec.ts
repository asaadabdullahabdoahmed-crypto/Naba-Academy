import { QueryRunner } from 'typeorm';
import { AddTeacherAssignmentPermission1793790000000 } from './1793790000000-AddTeacherAssignmentPermission';

describe('AddTeacherAssignmentPermission migration', () => {
  it('adds only the missing definition and never grants it to a role', async () => {
    const query = jest.fn().mockResolvedValue([]);
    const migration = new AddTeacherAssignmentPermission1793790000000();

    await migration.up({ query } as unknown as QueryRunner);

    expect(query).toHaveBeenCalledTimes(1);
    expect(query.mock.calls[0][0]).toContain("'academic.teacher_assignments.manage'");
    expect(query.mock.calls[0][0]).toContain('ON CONFLICT ("code") DO NOTHING');
    expect(query.mock.calls[0][0]).not.toContain('INSERT INTO "role_permissions"');
  });

  it('does not delete a definition that already has an approved grant', async () => {
    const query = jest.fn().mockResolvedValue([]);
    const migration = new AddTeacherAssignmentPermission1793790000000();

    await migration.down({ query } as unknown as QueryRunner);

    expect(query.mock.calls[0][0]).toContain('NOT EXISTS');
    expect(query.mock.calls[0][0]).toContain('FROM "role_permissions"');
  });
});
