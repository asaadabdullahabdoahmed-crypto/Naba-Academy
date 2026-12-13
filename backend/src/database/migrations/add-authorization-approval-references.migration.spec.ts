import { QueryRunner } from 'typeorm';
import { AddAuthorizationApprovalReferences1793800000000 } from './1793800000000-AddAuthorizationApprovalReferences';

describe('AddAuthorizationApprovalReferences migration', () => {
  it('adds nullable provenance columns without changing existing rows', async () => {
    const query = jest.fn().mockResolvedValue([]);

    await new AddAuthorizationApprovalReferences1793800000000().up({
      query,
    } as unknown as QueryRunner);

    expect(query).toHaveBeenCalledTimes(1);
    expect(query.mock.calls[0][0]).toContain('"role_permissions"');
    expect(query.mock.calls[0][0]).toContain('"user_role_assignments"');
    expect(query.mock.calls[0][0]).toContain('ADD COLUMN IF NOT EXISTS "approval_reference"');
  });

  it('refuses rollback when approval references have been recorded', async () => {
    const query = jest.fn().mockResolvedValueOnce([
      { role_grants_exist: true, role_assignments_exist: false },
    ]);

    await expect(
      new AddAuthorizationApprovalReferences1793800000000().down({
        query,
      } as unknown as QueryRunner),
    ).rejects.toThrow(/Refusing to remove authorization approval references/);
    expect(query).toHaveBeenCalledTimes(1);
  });
});
