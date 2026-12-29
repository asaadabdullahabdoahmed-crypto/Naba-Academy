import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useToast } from '../../components/ui/toast';
import { listAllMySections } from '../../services/academicOperationsClient';
import { broadcastAnnouncement } from '../../services/remainingAcademicClient';
import { InstructorAnnouncementsPage } from './InstructorAnnouncementsPage';

vi.mock('../../components/scaffold/PortalPage', () => ({
  PortalPage: ({ title, children }: { title: string; children?: React.ReactNode }) => (
    <div><h1>{title}</h1>{children}</div>
  ),
}));
vi.mock('../../components/ui/toast', () => ({ useToast: vi.fn() }));
vi.mock('../../i18n/dictionaries', () => ({ useTranslation: () => ({ isAr: false }) }));
vi.mock('../../services/academicOperationsClient', () => ({ listAllMySections: vi.fn() }));
vi.mock('../../services/remainingAcademicClient', () => ({ broadcastAnnouncement: vi.fn() }));

const section = {
  id: 'section-1',
  code: 'SEC-1',
  course: { id: 'course-1', code: 'CS1', nameAr: 'مقرر', nameEn: 'Course One' },
};
const toast = { success: vi.fn(), error: vi.fn() };

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(useToast).mockReturnValue({ toast } as never);
  vi.mocked(listAllMySections).mockResolvedValue([section] as never);
  vi.mocked(broadcastAnnouncement).mockResolvedValue({ recipientCount: 3 });
});

afterEach(() => cleanup());

describe('InstructorAnnouncementsPage', () => {
  it('targets an assigned section and reports the real broadcast recipient count', async () => {
    render(
      <MemoryRouter>
        <InstructorAnnouncementsPage locale="en" />
      </MemoryRouter>,
    );

    const sectionSelect = await screen.findByLabelText('Target Section');
    expect(await screen.findByRole('option', { name: 'CS1 · SEC-1' })).toBeTruthy();
    fireEvent.change(sectionSelect, { target: { value: section.id } });
    fireEvent.change(screen.getByLabelText('Announcement Title'), { target: { value: 'Schedule update' } });
    fireEvent.change(screen.getByLabelText('Message Body'), { target: { value: 'Class begins at 10.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Publish Announcement' }));

    await waitFor(() => {
      expect(broadcastAnnouncement).toHaveBeenCalledWith(section.id, 'Schedule update', 'Class begins at 10.');
    });
    expect(toast.success).toHaveBeenCalledWith('Announcement sent to 3 students.');
    expect(screen.getByText('Announcement history is not connected')).toBeTruthy();
  });
});
