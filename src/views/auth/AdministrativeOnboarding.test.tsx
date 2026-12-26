import React, { StrictMode } from 'react';
import {
  describe, it, expect, vi,
  beforeEach, afterEach
} from 'vitest';
import {
  render, screen, fireEvent, cleanup
} from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { VerifyOtpPage } from './VerifyOtpPage';
import { LoginPage } from './LoginPage';

const mocks = vi.hoisted(() => ({
  verifyEmail: vi.fn(),
  resendVerification: vi.fn(),
  login: vi.fn(),
  isAr: false
}));

vi.mock('../../services/authService', () => ({
  authService: {
    verifyEmail: mocks.verifyEmail,
    resendVerification: mocks.resendVerification
  }
}));

vi.mock('../../context/AuthContext', () => ({
  useAuth: () => ({ login: mocks.login })
}));

vi.mock('../../i18n/useTranslation', () => ({
  useTranslation: () => ({ isAr: mocks.isAr })
}));

vi.mock('../../components/scaffold/AuthCard', () => ({
  AuthCard: ({ children }: { children: React.ReactNode }) =>
    <div>{children}</div>
}));

const challenge = {
  code: 'PASSWORD_SETUP_REQUIRED'
};

const success = {
  success: true,
  message: 'Verified'
};

function verificationPage(strict = false) {
  const page = (
    <MemoryRouter
      initialEntries={['/en/auth/verify-email?token=test-token']}
    >
      <VerifyOtpPage locale="en" />
    </MemoryRouter>
  );
  return render(strict ? <StrictMode>{page}</StrictMode> : page);
}

function enter(label: string, value: string) {
  fireEvent.change(screen.getByLabelText(label), {
    target: { value }
  });
}

describe('Administrative onboarding', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.isAr = false;
  });

  afterEach(cleanup);

  it('requires password setup for invitation', async () => {
    mocks.verifyEmail.mockRejectedValueOnce(challenge);
    verificationPage();

    await screen.findByLabelText('New password');

    expect(mocks.verifyEmail)
      .toHaveBeenCalledWith('test-token');
  });

  it('avoids duplicate verification in StrictMode', async () => {
    mocks.verifyEmail.mockRejectedValueOnce(challenge);
    verificationPage(true);

    await screen.findByLabelText('New password');

    expect(mocks.verifyEmail)
      .toHaveBeenCalledTimes(1);
  });

  it('accepts invitation with matching passwords', async () => {
    mocks.verifyEmail
      .mockRejectedValueOnce(challenge)
      .mockResolvedValueOnce(success);

    verificationPage();

    await screen.findByLabelText('New password');

    enter('New password', 'SecurePassword42');
    enter('Confirm password', 'SecurePassword42');

    fireEvent.click(screen.getByRole('button', {
      name: 'Accept invitation and activate'
    }));

    await screen.findByText('Proceed to Sign In');

    expect(mocks.verifyEmail)
      .toHaveBeenLastCalledWith(
        'test-token', 'SecurePassword42'
      );
  });

  it('rejects mismatched passwords', async () => {
    mocks.verifyEmail.mockRejectedValueOnce(challenge);

    verificationPage();

    await screen.findByLabelText('New password');

    enter('New password', 'SecurePassword42');
    enter('Confirm password', 'AnotherPassword42');

    fireEvent.click(screen.getByRole('button', {
      name: 'Accept invitation and activate'
    }));

    await screen.findByText('Passwords do not match.');

    expect(mocks.verifyEmail)
      .toHaveBeenCalledTimes(1);
  });

  it('rejects weak passwords before API submission', async () => {
    mocks.verifyEmail.mockRejectedValueOnce(challenge);

    verificationPage();

    await screen.findByLabelText('New password');

    enter('New password', 'weak');
    enter('Confirm password', 'weak');

    fireEvent.click(screen.getByRole('button', {
      name: 'Accept invitation and activate'
    }));

    await screen.findByText(
      /Use 12–128 characters/
    );

    expect(mocks.verifyEmail)
      .toHaveBeenCalledTimes(1);
  });

  it('preserves regular email verification', async () => {
    mocks.verifyEmail.mockResolvedValueOnce(success);

    verificationPage();

    await screen.findByText('Proceed to Sign In');

    expect(screen.queryByLabelText('New password'))
      .toBeNull();
  });

  it('supports Arabic invitation instructions', async () => {
    mocks.isAr = true;
    mocks.verifyEmail.mockRejectedValueOnce(challenge);

    verificationPage();

    await screen.findByLabelText('كلمة المرور الجديدة');

    expect(screen.queryByLabelText('تأكيد كلمة المرور'))
      .not.toBeNull();
  });

  it('blocks login with temporary password', async () => {
    mocks.login.mockRejectedValueOnce({
      code: 'PASSWORD_CHANGE_REQUIRED',
      status: 403
    });

    render(
      <MemoryRouter>
        <LoginPage locale="en" />
      </MemoryRouter>
    );

    enter('Email address', 'user@example.com');
    enter('Password', 'TemporaryPassword42');

    fireEvent.click(screen.getByRole('button', {
      name: 'Sign in'
    }));

    await screen.findByText(/Your password is temporary/);

    expect(
      (screen.getByLabelText('Password') as HTMLInputElement)
        .value
    ).toBe('');
  });
});
