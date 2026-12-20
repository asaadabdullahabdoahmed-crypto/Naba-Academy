import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useToast } from '../../components/ui/toast';
import { requestAcademicDocument } from '../../services/completeAcademicClient';
import { StudentCertificatesPage } from './StudentCertificatesPage';

vi.mock('../../components/scaffold/PortalPage', () => ({
  PortalPage: ({ title, children, actions }: { title: string; children?: React.ReactNode; actions?: React.ReactNode }) => (
    <div><h1>{title}</h1>{actions}{children}</div>
  ),
}));
vi.mock('../../components/ui/toast', () => ({ useToast: vi.fn() }));
vi.mock('../../i18n/dictionaries', () => ({ useTranslation: () => ({ isAr: false }) }));
vi.mock('../../services/completeAcademicClient', () => ({ requestAcademicDocument: vi.fn() }));

const toast = { success: vi.fn(), error: vi.fn() };

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(useToast).mockReturnValue({ toast } as never);
  vi.mocked(requestAcademicDocument).mockResolvedValue({ id: 'request-1', verificationCode: 'not-yet-issued' });
});

afterEach(() => cleanup());

describe('StudentCertificatesPage', () => {
  it('submits the selected supported document type and displays the persisted request ID', async () => {
    render(
      <MemoryRouter>
        <StudentCertificatesPage locale="en" />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Request Document' }));
    fireEvent.change(screen.getByLabelText('Document type'), { target: { value: 'transcript' } });
    fireEvent.click(screen.getByRole('button', { name: 'Submit Request' }));

    await waitFor(() => expect(requestAcademicDocument).toHaveBeenCalledWith('transcript'));
    expect(toast.success).toHaveBeenCalledWith('Document request submitted.');
    expect(await screen.findByText('request-1')).toBeTruthy();
    expect(screen.getByText(/does not mean a document has been issued/)).toBeTruthy();
  });
});
