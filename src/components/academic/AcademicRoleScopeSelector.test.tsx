import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { AcademicRoleScopeSelector } from './AcademicRoleScopeSelector';

const mocks = vi.hoisted(() => ({
  colleges: vi.fn(),
  departments: vi.fn(),
  programs: vi.fn(),
}));

vi.mock('../../services/academicCatalogClient', () => ({
  academicCatalogClient: {
    listColleges: mocks.colleges,
    listDepartments: mocks.departments,
    listPrograms: mocks.programs,
  },
}));

vi.mock('../../utils/collectPages', () => ({
  collectPages: (load: (page: number, size: number) => Promise<unknown>) =>
    load(1, 100),
}));

const item = (id: string, name: string) => ({
  id,
  code: id,
  nameAr: name,
  nameEn: name,
  status: 'active',
});

beforeEach(() => {
  vi.resetAllMocks();
  mocks.colleges.mockResolvedValue([
    item('c1', 'College One'),
    item('c2', 'College Two'),
  ]);
  mocks.departments.mockResolvedValue([
    item('d1', 'Department One'),
    item('d2', 'Department Two'),
  ]);
  mocks.programs.mockResolvedValue([
    item('p1', 'Program One'),
  ]);
});

afterEach(cleanup);

async function selectCollege(id = 'c1') {
  await screen.findByRole('option', { name: 'College One — c1' });
  fireEvent.change(screen.getByLabelText('College'), {
    target: { value: id },
  });
  await screen.findByRole('option', {
    name: 'Department One — d1',
  });
}

describe('Academic role scope selection', () => {
  it('loads colleges without requiring a university', async () => {
    render(<AcademicRoleScopeSelector
      isAr={false}
      includeProgram={false}
      onChange={vi.fn()}
    />);

    await screen.findByRole('option', {
      name: 'College One — c1',
    });

    expect(mocks.colleges).toHaveBeenCalled();
    expect(mocks.departments).not.toHaveBeenCalled();
    expect(screen.queryByLabelText('University')).toBeNull();
  });

  it('returns the selected department ID', async () => {
    const onChange = vi.fn();

    render(<AcademicRoleScopeSelector
      isAr={false}
      includeProgram={false}
      onChange={onChange}
    />);

    await selectCollege();

    fireEvent.change(screen.getByLabelText('Department'), {
      target: { value: 'd1' },
    });

    expect(onChange).toHaveBeenLastCalledWith('d1');
  });

  it('requires a program when program scope is selected', async () => {
    const onChange = vi.fn();

    render(<AcademicRoleScopeSelector
      isAr={false}
      includeProgram
      onChange={onChange}
    />);

    await selectCollege();

    fireEvent.change(screen.getByLabelText('Department'), {
      target: { value: 'd1' },
    });

    expect(onChange).toHaveBeenLastCalledWith('');

    await screen.findByRole('option', {
      name: 'Program One — p1',
    });

    fireEvent.change(screen.getByLabelText('Program'), {
      target: { value: 'p1' },
    });

    expect(onChange).toHaveBeenLastCalledWith('p1');
  });

  it('clears the previous scope when the college changes', async () => {
    const onChange = vi.fn();

    render(<AcademicRoleScopeSelector
      isAr={false}
      includeProgram
      onChange={onChange}
    />);

    await selectCollege();

    fireEvent.change(screen.getByLabelText('Department'), {
      target: { value: 'd1' },
    });

    await screen.findByRole('option', {
      name: 'Program One — p1',
    });

    fireEvent.change(screen.getByLabelText('Program'), {
      target: { value: 'p1' },
    });

    fireEvent.change(screen.getByLabelText('College'), {
      target: { value: 'c2' },
    });

    expect(onChange).toHaveBeenLastCalledWith('');
    expect((screen.getByLabelText('Department') as HTMLSelectElement).value).toBe('');
    expect((screen.getByLabelText('Program') as HTMLSelectElement).value).toBe('');
  });

  it('reports a failed request and supports retry', async () => {
    mocks.colleges.mockRejectedValueOnce(new Error('Network error'));

    render(<AcademicRoleScopeSelector
      isAr={false}
      includeProgram={false}
      onChange={vi.fn()}
    />);

    await screen.findByRole('alert');

    fireEvent.click(screen.getByRole('button', {
      name: 'Retry',
    }));

    await screen.findByRole('option', {
      name: 'College One — c1',
    });

    await waitFor(() => {
      expect(screen.queryByRole('alert')).toBeNull();
    });
  });
});
