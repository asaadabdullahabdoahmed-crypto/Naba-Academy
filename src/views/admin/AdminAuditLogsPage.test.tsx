import React from 'react';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { AdminAuditLogsPage } from './AdminAuditLogsPage';

vi.mock('../../i18n/dictionaries', () => ({
  useTranslation: () => ({
    t: (key: string) => key.split('.').at(-1),
    formatDate: (value: string) => value,
  }),
}));
vi.mock('../../components/scaffold/PortalPage', () => ({
  PortalPage: ({ children }: { children?: React.ReactNode }) => <div>{children}</div>,
}));
vi.mock('../../services/completeAcademicClient', () => ({
  listAdministrationAuditEvents: vi.fn(),
}));

import { listAdministrationAuditEvents } from '../../services/completeAcademicClient';

describe('AdminAuditLogsPage', () => {
  it('renders only fields returned by the academic audit API and filters by recorded action', async () => {
    vi.mocked(listAdministrationAuditEvents).mockResolvedValue([{
      id: 'event-1',
      actorUserId: 'actor-1',
      action: 'FINANCE_POSTED',
      entityType: 'finance_ledger_entry',
      entityId: 'entry-1',
      details: { amountMinor: 1250 },
      occurredAt: '2026-12-01T10:00:00Z',
    }]);

    render(
      <MemoryRouter initialEntries={['/en/admin/audit']}>
        <AdminAuditLogsPage locale="en" />
      </MemoryRouter>,
    );

    expect((await screen.findAllByText('FINANCE_POSTED')).length).toBe(2);
    expect(screen.getByText('actor-1')).toBeTruthy();
    expect(screen.queryByText('IP Address')).toBeNull();
    expect(screen.queryByText('Connected to Institutional Audit')).toBeNull();
  });
});
