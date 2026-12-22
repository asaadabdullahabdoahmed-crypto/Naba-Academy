import { apiClient } from './apiClient';

const base = '/admin/academic-structure';
const part = encodeURIComponent;
export const academicCalendarAdminClient = {
  createTerm: (input: { code: string; nameAr: string; nameEn: string; startsOn: string; endsOn: string }) =>
    apiClient.post<{ id: string }>(base + '/terms/create', input),
  activateTerm: (id: string) => apiClient.post<{ id: string }>(base + '/terms/' + part(id) + '/activate', {}),
  createOffering: (courseId: string, input: { termId: string; code: string }) =>
    apiClient.post<{ id: string }>(base + '/courses/' + part(courseId) + '/offerings', input),
  openOffering: (id: string) => apiClient.post<{ id: string }>(base + '/offerings/' + part(id) + '/open', {}),
};
