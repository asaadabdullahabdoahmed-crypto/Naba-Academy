import { DataSource, Repository } from 'typeorm';
import { EmailVerificationService } from './email-verification.service';
import { AuthenticationService } from './authentication.service';
import { PasswordResetService } from './password-reset.service';
import { SessionService } from './session.service';
import { UserEntity } from '../../infrastructure/persistence/entities/user.entity';
import { EmailVerificationTokenEntity } from '../../infrastructure/persistence/entities/email-verification-token.entity';
import { PasswordResetTokenEntity } from '../../infrastructure/persistence/entities/password-reset-token.entity';
import { SecureTokenService } from '../../infrastructure/security/secure-token.service';
import { PasswordHasher } from '../ports/password-hasher.port';
import { EmailSender } from '../ports/email-sender.port';

describe('Administrative credential onboarding', () => {
  const password = 'MyNewPassword42';
  const makeVerification = (mode: 'invite' | 'direct' | null) => {
    const user = {
      id: 'user-1', email: 'user@example.com', accountStatus: 'pending_verification',
      emailVerifiedAt: null, onboardingMode: mode, passwordHash: 'initial-hash',
      failedLoginCount: 0, lockedUntil: null,
    };
    const token = { userId: user.id, tokenHash: 'hash', usedAt: null,
      expiresAt: new Date(Date.now() + 60_000) };
    const manager = {
      findOne: jest.fn(async (entity: unknown) => entity === UserEntity ? user : token),
      save: jest.fn(async (_entity: unknown, item: unknown) => item),
      update: jest.fn(async () => ({})),
      create: jest.fn((_entity: unknown, value: unknown) => value),
    };
    const hasher = { hash: jest.fn(async () => 'new-hash'), verify: jest.fn() };
    const service = new EmailVerificationService(
      {} as Repository<UserEntity>,
      { findOne: jest.fn(async () => token) } as unknown as Repository<EmailVerificationTokenEntity>,
      { transaction: async (fn: (m: typeof manager) => unknown) => fn(manager) } as unknown as DataSource,
      { hashToken: () => 'hash' } as unknown as SecureTokenService,
      {} as EmailSender, hasher as unknown as PasswordHasher,
    );
    return { service, manager, user, token, hasher };
  };

  it('requires a password without consuming a valid invitation', async () => {
    const { service, manager, token, hasher } = makeVerification('invite');
    await expect(service.verifyEmail('token')).rejects.toMatchObject({ code: 'PASSWORD_SETUP_REQUIRED' });
    expect(token.usedAt).toBeNull();
    expect(manager.save).not.toHaveBeenCalled();
    expect(hasher.hash).not.toHaveBeenCalled();
  });

  it('rejects weak passwords without consuming the invitation', async () => {
    const { service, manager, token } = makeVerification('invite');
    await expect(service.verifyEmail('token', 'short')).rejects.toMatchObject({ code: 'PASSWORD_POLICY_VIOLATION' });
    expect(token.usedAt).toBeNull();
    expect(manager.save).not.toHaveBeenCalled();
  });

  it('sets the initial password, consumes the invitation and activates atomically', async () => {
    const { service, manager, user, token } = makeVerification('invite');
    await expect(service.verifyEmail('token', password)).resolves.toMatchObject({ success: true });
    expect(user.onboardingMode).toBeNull();
    expect(user.passwordHash).toBe('new-hash');
    expect(user.accountStatus).toBe('active');
    expect(token.usedAt).toBeInstanceOf(Date);
    expect(manager.update).toHaveBeenCalled();
    await expect(service.verifyEmail('token', password)).rejects.toMatchObject({ code: 'VERIFICATION_TOKEN_ALREADY_USED' });
  });

  it.each(['direct', null] as const)('verification token cannot reset non-invitation password (%s)', async (mode) => {
    const { service, manager, user } = makeVerification(mode);
    await expect(service.verifyEmail('token', password)).rejects.toThrow();
    expect(user.passwordHash).toBe('initial-hash');
    expect(manager.save).not.toHaveBeenCalled();
  });

  it('direct account verifies email but still requires credential rotation', async () => {
    const { service, user } = makeVerification('direct');
    await service.verifyEmail('token');
    expect(user.accountStatus).toBe('active');
    expect(user.onboardingMode).toBe('direct');
    expect(user.passwordHash).toBe('initial-hash');
  });

  it('correct temporary credentials cannot authenticate or issue a normal login', async () => {
    const user = { id: 'user-1', accountStatus: 'active', emailVerifiedAt: new Date(),
      onboardingMode: 'direct', passwordHash: 'initial-hash', failedLoginCount: 0 };
    const repo = { findOne: jest.fn(async () => user), update: jest.fn() };
    const service = new AuthenticationService(repo as unknown as Repository<UserEntity>,
      { verify: jest.fn(async () => true) } as unknown as PasswordHasher);
    await expect(service.authenticate({ email: 'user@example.com', password }))
      .rejects.toMatchObject({ code: 'PASSWORD_CHANGE_REQUIRED' });
    expect(repo.update).not.toHaveBeenCalled();
  });

  const makeReset = (samePassword: boolean) => {
    const user = { id: 'user-1', accountStatus: 'active', emailVerifiedAt: new Date(),
      onboardingMode: 'direct', passwordHash: 'initial-hash', failedLoginCount: 0 };
    const token = { id: 'token-1', userId: user.id, usedAt: null,
      expiresAt: new Date(Date.now() + 60_000) };
    const chain = { update: jest.fn().mockReturnThis(), set: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(), andWhere: jest.fn().mockReturnThis(),
      execute: jest.fn(async () => ({})) };
    const manager = {
      findOne: jest.fn(async (entity: unknown) => entity === UserEntity ? user : token),
      save: jest.fn(async (_entity: unknown, item: unknown) => item),
      createQueryBuilder: jest.fn(() => chain),
    };
    const sessions = { revokeAllUserSessions: jest.fn(async () => 0) };
    const service = new PasswordResetService(
      {} as Repository<UserEntity>, {} as Repository<PasswordResetTokenEntity>,
      { transaction: async (fn: (m: typeof manager) => unknown) => fn(manager) } as unknown as DataSource,
      { hash: jest.fn(async () => 'new-hash'), verify: jest.fn(async () => samePassword) } as unknown as PasswordHasher,
      { hashToken: () => 'hash' } as unknown as SecureTokenService,
      {} as EmailSender, sessions as unknown as SessionService,
    );
    return { service, user, token, manager, sessions };
  };

  it('refuses reusing the initial direct password', async () => {
    const { service, user, token, manager } = makeReset(true);
    await expect(service.resetPassword({ token: 'reset', password })).rejects.toMatchObject({ code: 'PASSWORD_POLICY_VIOLATION' });
    expect(user.onboardingMode).toBe('direct');
    expect(token.usedAt).toBeNull();
    expect(manager.save).not.toHaveBeenCalled();
  });

  it('clears direct onboarding after password rotation and revokes existing sessions', async () => {
    const { service, user, token, sessions } = makeReset(false);
    await expect(service.resetPassword({ token: 'reset', password })).resolves.toMatchObject({ success: true });
    expect(user.onboardingMode).toBeNull();
    expect(user.passwordHash).toBe('new-hash');
    expect(token.usedAt).toBeInstanceOf(Date);
    expect(sessions.revokeAllUserSessions).toHaveBeenCalled();
  });
});
