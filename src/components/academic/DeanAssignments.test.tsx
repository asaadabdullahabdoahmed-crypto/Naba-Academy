import React from 'react';
import {
  render,
  screen,
  fireEvent,
  waitFor,
  cleanup,
} from '@testing-library/react';
import {
  describe,
  it,
  expect,
  vi,
  beforeEach,
  afterEach,
} from 'vitest';

import { DeanAssignments } from './DeanAssignments';
import { apiClient } from '../../services/apiClient';

vi.mock('../../services/apiClient', () => ({
  apiClient: {
    get: vi.fn(),
    post: vi.fn(),
  },
}));

vi.mock('../../utils/collectPages', () => ({
  collectPages: vi.fn(async (load: any) => {
    const result = await load(1, 100);
    return result.data;
  }),
}));

const offering = {
  id: 'offering-1',
  code: 'AI101',
  status: 'open',
  courseNameAr: 'الذكاء الاصطناعي',
  courseNameEn: 'Artificial Intelligence',
  departmentNameAr: 'علوم الحاسوب',
  departmentNameEn: 'Computer Science',
  termNameAr: 'الفصل الأول',
  termNameEn: 'First term',
  termStatus: 'active',
};

const candidate = {
  id: 'user-1',
  nameAr: 'أحمد محمد',
  nameEn: 'Ahmed Mohammed',
};

const section = {
  id: 'section-1',
  status: 'open',
  capacity: 30,
};

function mockData() {
  vi.mocked(apiClient.get).mockImplementation(
    async (url: string) => {
      if (url.endsWith('/offerings')) {
        return [offering] as any;
      }

      if (url.includes('/eligible-')) {
        return {
          data: [candidate],
          meta: {
            page: 1,
            pageSize: 100,
            total: 1,
            totalPages: 1,
          },
        } as any;
      }

      throw new Error(`Unexpected GET: ${url}`);
    }
  );

  vi.mocked(apiClient.post).mockImplementation(
    async (url: string) => {
      if (url.endsWith('/default-section')) {
        return section as any;
      }

      return { id: 'assignment-1' } as any;
    }
  );
}

async function selectCandidate() {
  await screen.findByRole('option', {
    name: /Artificial Intelligence/,
  });

  fireEvent.change(screen.getByLabelText('Course'), {
    target: { value: offering.id },
  });

  await screen.findByRole('option', {
    name: candidate.nameEn,
  });

  const select = screen.getByRole('combobox', {
    name: /Instructor name|Student name/,
  });

  fireEvent.change(select, {
    target: { value: candidate.id },
  });
}

describe('Dean academic assignments', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mockData();
  });

  afterEach(cleanup);

  it('loads available offerings without creating a section', async () => {
    render(<DeanAssignments isAr={false} />);

    await screen.findByRole('option', {
      name: /Artificial Intelligence/,
    });

    expect(apiClient.get).toHaveBeenCalledWith(
      '/dean/college/offerings'
    );

    expect(apiClient.post).not.toHaveBeenCalled();
  });

  it('assigns an instructor only after explicit save', async () => {
    render(<DeanAssignments isAr={false} />);

    await selectCandidate();

    expect(apiClient.post).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', {
      name: 'Save assignment',
    }));

    await screen.findByText(
      'Assignment saved successfully.'
    );

    expect(apiClient.post).toHaveBeenCalledWith(
      '/dean/college/offerings/offering-1/default-section',
      { capacity: 30 }
    );

    expect(apiClient.post).toHaveBeenCalledWith(
      '/dean/college/sections/section-1/teachers',
      { teacherUserId: 'user-1' }
    );
  });

  it('enrolls an eligible student into an open section', async () => {
    render(<DeanAssignments isAr={false} />);

    await screen.findByRole('button', {
      name: 'Enroll student',
    });

    fireEvent.click(screen.getByRole('button', {
      name: 'Enroll student',
    }));

    await selectCandidate();

    fireEvent.click(screen.getByRole('button', {
      name: 'Save assignment',
    }));

    await screen.findByText(
      'Assignment saved successfully.'
    );

    expect(apiClient.post).toHaveBeenCalledWith(
      '/dean/college/sections/section-1/enrollments',
      { studentUserId: 'user-1' }
    );
  });

  it('prevents enrollment when the section is not open', async () => {
    vi.mocked(apiClient.post).mockResolvedValue({
      ...section,
      status: 'planned',
    } as any);

    render(<DeanAssignments isAr={false} />);

    await screen.findByRole('button', {
      name: 'Enroll student',
    });

    fireEvent.click(screen.getByRole('button', {
      name: 'Enroll student',
    }));

    await selectCandidate();

    fireEvent.click(screen.getByRole('button', {
      name: 'Save assignment',
    }));

    await screen.findByText(
      /Enrollment requires an open section/
    );

    expect(apiClient.post).toHaveBeenCalledTimes(1);
  });

  it('does not report success when assignment is rejected', async () => {
    vi.mocked(apiClient.post)
      .mockResolvedValueOnce(section as any)
      .mockRejectedValueOnce(new Error('Forbidden'));

    render(<DeanAssignments isAr={false} />);

    await selectCandidate();

    fireEvent.click(screen.getByRole('button', {
      name: 'Save assignment',
    }));

    await screen.findByText(/Assignment failed/);

    expect(
      screen.queryByText('Assignment saved successfully.')
    ).toBeNull();
  });

  it('reports failed offering requests and supports retry', async () => {
    vi.mocked(apiClient.get)
      .mockRejectedValueOnce(new Error('Unavailable'));

    render(<DeanAssignments isAr={false} />);

    await screen.findByText('Unable to load courses.');

    fireEvent.click(screen.getByRole('button', {
      name: 'Retry',
    }));

    await waitFor(() => {
      expect(screen.getByRole('option', {
        name: /Artificial Intelligence/,
      })).toBeTruthy();
    });
  });
});
