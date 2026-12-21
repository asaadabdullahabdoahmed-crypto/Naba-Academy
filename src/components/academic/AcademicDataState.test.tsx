import { describe, expect, it } from 'vitest';
import { ApiError } from '../../services/apiClient';
import { getAcademicDataState } from './AcademicDataState';

describe('getAcademicDataState', () => {
  it('distinguishes a disabled academic operations flag from other service errors', () => {
    expect(getAcademicDataState(new ApiError(
      'Academic operations are disabled until explicitly enabled in this environment',
      'HTTP_503',
      503,
    ))).toBe('disabled');
    expect(getAcademicDataState(new ApiError('Service unavailable', 'HTTP_503', 503))).toBe('error');
  });

  it('separates authentication and authorization failures', () => {
    expect(getAcademicDataState(new ApiError('Expired', 'HTTP_401', 401))).toBe('unauthenticated');
    expect(getAcademicDataState(new ApiError('Forbidden', 'HTTP_403', 403))).toBe('forbidden');
  });

  it('distinguishes disabled academic feature flags from permission denials', () => {
    for (const code of [
      'ACADEMIC_OPERATIONS_DISABLED',
      'ASSESSMENTS_DISABLED',
      'ACADEMIC_WORKFLOWS_DISABLED',
      'COMPLETE_ACADEMIC_DISABLED',
    ]) {
      expect(getAcademicDataState(new ApiError('Feature disabled', code, 403))).toBe('disabled');
    }
    expect(getAcademicDataState(new ApiError('Forbidden', 'HTTP_403', 403))).toBe('forbidden');
  });
});
