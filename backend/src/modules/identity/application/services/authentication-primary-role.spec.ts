import { AuthenticationService } from './authentication.service';

describe('Automatic primary role resolution', () => {
  function serviceFor(codes: string[]) {
    const userRepository = {
      findOne: jest.fn().mockResolvedValue({
        id: 'test-user',
        email: 'test@example.test',
        accountStatus: 'active',
        emailVerifiedAt: new Date(),
        createdAt: new Date(),
      }),
    };

    const assignments = {
      find: jest.fn().mockResolvedValue(
        codes.map((code) => ({
          role: { code },
          scopeType: 'global',
          scopeId: null,
        })),
      ),
    };

    return new AuthenticationService(
      userRepository as never,
      {} as never,
      assignments as never,
    );
  }

  it.each([
    [['student', 'system_admin'], 'system_admin'],
    [['system_admin', 'student'], 'system_admin'],
    [['student', 'college_dean'], 'college_dean'],
    [['college_dean', 'system_admin'], 'system_admin'],
    [['student', 'department_head'], 'department_head'],
    [['student', 'instructor'], 'instructor'],
    [['student'], 'student'],
    [[], ''],
    [['unknown_role'], ''],
  ])('resolves %j to %s', async (roles, expected) => {
    const profile = await serviceFor(roles)
      .getUserProfile('test-user');

    expect(profile.primaryRole).toBe(expected);
  });
});
