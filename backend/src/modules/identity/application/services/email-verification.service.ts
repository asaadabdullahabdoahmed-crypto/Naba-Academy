import { Injectable, Inject, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource, MoreThanOrEqual, IsNull } from 'typeorm';
import { UserEntity } from '../../infrastructure/persistence/entities/user.entity';
import { EmailVerificationTokenEntity } from '../../infrastructure/persistence/entities/email-verification-token.entity';
import { UserAccountStatusEventEntity } from '../../infrastructure/persistence/entities/user-account-status-event.entity';
import { SecureTokenService } from '../../infrastructure/security/secure-token.service';
import { normalizeEmail } from '../../infrastructure/security/email-normalizer';
import { assertPasswordPolicy } from '../../infrastructure/security/password-policy';
import { PasswordHasher, PASSWORD_HASHER } from '../ports/password-hasher.port';
import { BadRequestException } from '@nestjs/common';
import {
  EmailSender,
  EMAIL_SENDER,
} from '../ports/email-sender.port';
import {
  InvalidVerificationTokenException,
  VerificationTokenExpiredException,
  VerificationTokenAlreadyUsedException,
  AccountDisabledException,
  PasswordSetupRequiredException,
} from '../../domain/identity.errors';

export interface VerifyEmailResult {
  success: boolean;
  email: string;
  message: string;
}

export interface ResendVerificationResult {
  success: boolean;
  message: string;
}

@Injectable()
export class EmailVerificationService {
  private readonly logger = new Logger(EmailVerificationService.name);

  constructor(
    @InjectRepository(UserEntity)
    private readonly userRepository: Repository<UserEntity>,
    @InjectRepository(EmailVerificationTokenEntity)
    private readonly tokenRepository: Repository<EmailVerificationTokenEntity>,
    private readonly dataSource: DataSource,
    private readonly secureTokenService: SecureTokenService,
    @Inject(EMAIL_SENDER)
    private readonly emailSender: EmailSender,
    @Inject(PASSWORD_HASHER)
    private readonly passwordHasher?: PasswordHasher,
  ) {}

  async verifyEmail(rawToken: string, password?: string): Promise<VerifyEmailResult> {
    if (!rawToken || typeof rawToken !== 'string') {
      throw new InvalidVerificationTokenException();
    }

    const tokenHash = this.secureTokenService.hashToken(rawToken.trim());

    const snapshot = await this.tokenRepository.findOne({ where: { tokenHash } });
    if (!snapshot) throw new InvalidVerificationTokenException();
    if (snapshot.usedAt !== null) throw new VerificationTokenAlreadyUsedException();
    if (snapshot.expiresAt <= new Date()) throw new VerificationTokenExpiredException();
    const user = await this.dataSource.transaction(async (manager) => {
      const user = await manager.findOne(UserEntity, {
        where: { id: snapshot.userId }, lock: { mode: 'pessimistic_write' },
      });
      if (!user) throw new InvalidVerificationTokenException();
      if (user.accountStatus === 'disabled') throw new AccountDisabledException();
      const tokenRecord = await manager.findOne(EmailVerificationTokenEntity, {
        where: { tokenHash, userId: user.id }, lock: { mode: 'pessimistic_write' },
      });
      if (!tokenRecord) throw new InvalidVerificationTokenException();
      if (tokenRecord.usedAt !== null) throw new VerificationTokenAlreadyUsedException();
      const now = new Date();
      if (tokenRecord.expiresAt <= now) throw new VerificationTokenExpiredException();

      const acceptingInvitation = user.onboardingMode === 'invite';
      if (acceptingInvitation) {
        if (user.accountStatus !== 'pending_verification' || user.emailVerifiedAt) {
          throw new InvalidVerificationTokenException();
        }
        if (password === undefined) throw new PasswordSetupRequiredException();
        if (typeof password !== 'string') throw new BadRequestException('Invalid password');
        assertPasswordPolicy(password);
        if (!this.passwordHasher) throw new Error('Password hasher is not configured');
        user.passwordHash = await this.passwordHasher.hash(password);
        user.passwordChangedAt = now;
        user.failedLoginCount = 0;
        user.lockedUntil = null;
        user.onboardingMode = null;
      } else if (password !== undefined) {
        // A verification token for self-registration or direct mode must never reset a password.
        throw new BadRequestException('Password setup is not available for this verification token');
      }

      // Mark token as used
      tokenRecord.usedAt = now;
      await manager.save(EmailVerificationTokenEntity, tokenRecord);
      await manager.update(EmailVerificationTokenEntity,
        { userId: user.id, usedAt: IsNull() }, { usedAt: now });

      // Transition user to active if currently pending verification
      const previousStatus = user.accountStatus;
      user.emailVerifiedAt = now;
      user.accountStatus = 'active';
      await manager.save(UserEntity, user);

      // Record status transition event if changed
      if (previousStatus !== 'active') {
        const event = manager.create(UserAccountStatusEventEntity, {
          userId: user.id,
          previousStatus,
          newStatus: 'active',
          actorUserId: user.id,
          reason: acceptingInvitation
            ? 'Administrative invitation accepted and password established'
            : 'Email address verified successfully',
        });
        await manager.save(UserAccountStatusEventEntity, event);
      }
      return user;
    });

    return {
      success: true,
      email: user.email,
      message: 'Email verified successfully. Your account is now active.',
    };
  }

  async resendVerification(email: string): Promise<ResendVerificationResult> {
    const genericResponse: ResendVerificationResult = {
      success: true,
      message:
        'If an unverified account exists, your request was received; email delivery is not confirmed by this response.',
    };

    if (!email) {
      return genericResponse;
    }

    const { normalizedEmail } = normalizeEmail(email);

    const delivery = await this.dataSource.transaction(async (manager) => {
      const user = await manager.findOne(UserEntity, {
        where: { normalizedEmail }, lock: { mode: 'pessimistic_write' },
      });
      if (!user || user.accountStatus !== 'pending_verification' || user.emailVerifiedAt !== null) {
        this.secureTokenService.generateToken();
        return null;
      }
      const now = new Date();
      const latestToken = await manager.findOne(EmailVerificationTokenEntity, {
        where: { userId: user.id }, order: { createdAt: 'DESC' },
      });
      if (latestToken && now.getTime() - latestToken.createdAt.getTime() < 60000) return null;
      const hourlyCount = await manager.count(EmailVerificationTokenEntity, {
        where: { userId: user.id, createdAt: MoreThanOrEqual(new Date(now.getTime() - 3600000)) },
      });
      if (hourlyCount >= 5) return null;
      const { rawToken, tokenHash } = this.secureTokenService.generateToken();
      await manager.update(EmailVerificationTokenEntity,
        { userId: user.id, usedAt: IsNull() }, { usedAt: now });
      const token = manager.create(EmailVerificationTokenEntity, {
        userId: user.id, tokenHash, expiresAt: new Date(now.getTime() + 86400000), usedAt: null,
      });
      await manager.save(EmailVerificationTokenEntity, token);
      return { email: user.email, rawToken };
    });
    if (!delivery) return genericResponse;

    // Send email
    try {
      await this.emailSender.sendVerificationEmail(delivery.email, delivery.rawToken);
    } catch {
      this.logger.error(
        'Verification email resend failed. Check the email provider configuration and provider logs.',
      );
    }

    return genericResponse;
  }
}
