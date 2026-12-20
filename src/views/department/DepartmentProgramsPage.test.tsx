import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useAuth } from '../../context/AuthContext';
import { academicCatalogClient } from '../../services/academicCatalogClient';
import { DepartmentProgramDetailPage } from './DepartmentProgramDetailPage';
import { DepartmentProgramsPage } from './DepartmentProgramsPage';

vi.mock('../../context/AuthContext', () => ({ useAuth: vi.fn() }));
vi.mock('../../i18n/dictionaries', () => ({ useTranslation: () => ({ isAr: false }) }));
vi.mock('../../components/scaffold/PortalPage', () => ({
  PortalPage: ({ title, children }: { title: string; children?: React.ReactNode }) => (
    <div><h1>{title}</h1>{children}</div>
  ),
}));
vi.mock('../../services/academicCatalogClient', () => ({
  academicCatalogClient: {
    listPrograms: vi.fn(),
    getProgram: vi.fn(),
  },
}));

const program = {
  id: 'program-1',
  code: 'BS-CS',
  nameAr: 'علوم الحاسب',
  nameEn: 'Computer Science',
  status: 'active' as const,
  departmentId: 'department-1',
  credentialLevel: { id: 'level-1', code: 'BSC', nameAr: 'بكالوريوس', nameEn: 'Bachelor', status: 'active' as const },
  department: {
    id: 'department-1',
    code: 'CS',
    nameAr: 'قسم الحاسوب',
    nameEn: 'Computer Science Department',
    status: 'active' as const,
    collegeId: 'college-1',
    college: {
      id: 'college-1',
      code: 'SCI',
      nameAr: 'كلية العلوم',
      nameEn: 'Science College',
      status: 'active' as const,
      universityId: 'university-1',
      university: {
        id: 'university-1',
        code: 'NABA',
        nameAr: 'أكاديمية نبأ',
        nameEn: 'Naba Academy',
        status: 'active' as const,
      },
    },
  },
};

const meta = {
  page: 1,
  pageSize: 20,
  totalItems: 1,
  totalPages: 1,
  hasNext: false,
  hasPrevious: false,
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv('VITE_ACADEMIC_CATALOG_READS_ENABLED', 'true');
  vi.mocked(useAuth).mockReturnValue({
    user: { roles: [{ code: 'department_head', scopeType: 'department', scopeId: 'department-1' }] },
  } as never);
  vi.mocked(academicCatalogClient.listPrograms).mockResolvedValue({ data: [program], meta });
  vi.mocked(academicCatalogClient.getProgram).mockResolvedValue(program);
});

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
});

describe('Department program catalog views', () => {
  it('loads program records for the persisted department role scope and navigates to real program details', async () => {
    render(
      <MemoryRouter initialEntries={['/en/department/programs']}>
        <Routes>
          <Route path="/:locale/department/programs" element={<DepartmentProgramsPage locale="en" />} />
          <Route path="/:locale/department/programs/:programId" element={<DepartmentProgramDetailPage locale="en" />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(await screen.findByText('Computer Science')).toBeTruthy();
    expect(academicCatalogClient.listPrograms).toHaveBeenCalledWith(
      'department-1',
      expect.objectContaining({ page: 1, pageSize: 20 }),
      expect.any(AbortSignal),
    );
    fireEvent.click(screen.getByRole('link', { name: 'View program details' }));

    expect(await screen.findByText('Science College')).toBeTruthy();
    expect(academicCatalogClient.getProgram).toHaveBeenCalledWith('program-1', expect.any(AbortSignal));
    expect(screen.getByRole('status').textContent).toContain('no study-plan revisions');
  });

  it('applies search to the live catalog request instead of filtering an empty local placeholder', async () => {
    render(<MemoryRouter><DepartmentProgramsPage locale="en" /></MemoryRouter>);
    await screen.findByText('Computer Science');
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search programs' }), {
      target: { value: 'BS-CS' },
    });

    await waitFor(() => {
      expect(academicCatalogClient.listPrograms).toHaveBeenLastCalledWith(
        'department-1',
        expect.objectContaining({ search: 'BS-CS', page: 1 }),
        expect.any(AbortSignal),
      );
    });
  });
});
