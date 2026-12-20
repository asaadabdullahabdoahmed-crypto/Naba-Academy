import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { verifyAcademicDocument } from '../../services/completeAcademicClient';
import { AlumniVerificationPage } from './AlumniVerificationPage';

vi.mock('../../components/scaffold/PortalPage', () => ({
  PortalPage: ({ title, children }: { title: string; children?: React.ReactNode }) => (
    <div><h1>{title}</h1>{children}</div>
  ),
}));
vi.mock('../../i18n/dictionaries', () => ({ useTranslation: () => ({ isAr: false }) }));
vi.mock('../../services/completeAcademicClient', () => ({ verifyAcademicDocument: vi.fn() }));

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(verifyAcademicDocument).mockResolvedValue({
    verificationCode: 'NABA-CODE',
    documentType: 'transcript',
    issuedAt: '2026-12-01T10:00:00.000Z',
    status: 'issued',
  });
});

afterEach(() => cleanup());

describe('AlumniVerificationPage', () => {
  it('verifies a document code and renders the server result', async () => {
    render(
      <MemoryRouter>
        <AlumniVerificationPage locale="en" />
      </MemoryRouter>,
    );

    fireEvent.change(screen.getByLabelText('Document verification code'), { target: { value: ' NABA-CODE ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Verify' }));

    await waitFor(() => expect(verifyAcademicDocument).toHaveBeenCalledWith('NABA-CODE'));
    expect(await screen.findByText('Document verified')).toBeTruthy();
    expect(screen.getByText('transcript')).toBeTruthy();
    expect(screen.getByText('issued')).toBeTruthy();
  });
});
