import React from 'react';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { I18nProvider } from '../../i18n/I18nProvider';
import { Topbar } from './Topbar';

vi.mock('../../context/AuthContext', () => ({
  useAuth: () => ({ user: null, logout: vi.fn() }),
}));
vi.mock('../../services/remainingAcademicClient', () => ({
  getNotifications: vi.fn().mockResolvedValue([]),
  markNotificationRead: vi.fn(),
}));

function renderTopbar(locale: 'ar' | 'en') {
  return render(
    <MemoryRouter initialEntries={[`/${locale}/student/dashboard`]}>
      <I18nProvider locale={locale}>
        <Topbar
          locale={locale}
          isMobileSidebarOpen={false}
          onOpenRouteVerifier={vi.fn()}
        />
      </I18nProvider>
    </MemoryRouter>,
  );
}

afterEach(() => cleanup());

describe('Topbar language switch', () => {
  it.each([
    ['en', 'العربية'],
    ['ar', 'English'],
  ] as const)('has a localized accessible name in %s', (locale, targetLanguage) => {
    renderTopbar(locale);

    expect(screen.getByRole('button', { name: targetLanguage }).getAttribute('aria-label'))
      .toBe(targetLanguage);
  });
});
