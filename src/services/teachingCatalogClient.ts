import { buildQueryString } from '../utils/buildQueryString';
import type { CourseReference, OfferingReference, ReferencePage, ReferenceQuery, TermReference } from '../contracts/teachingCatalog';
import { apiClient } from './apiClient';

function queryString(
  query: ReferenceQuery & {
    departmentId?: string;
    termId?: string;
  } = {},
) {
  return buildQueryString(
    query,
    ['page', 'pageSize', 'search', 'departmentId', 'termId'],
  );
}

export const teachingCatalogClient = {
  listCourses: (query: ReferenceQuery & { departmentId?: string }, signal?: AbortSignal) =>
    apiClient.get<ReferencePage<CourseReference>>(`/academic/courses${queryString(query)}`, { signal, cache: 'no-store' }),
  getCourse: (id: string, signal?: AbortSignal) =>
    apiClient.get<CourseReference>(`/academic/courses/${encodeURIComponent(id)}`, { signal, cache: 'no-store' }),
  listTerms: (query: ReferenceQuery, signal?: AbortSignal) =>
    apiClient.get<ReferencePage<TermReference>>(`/academic/terms${queryString(query)}`, { signal, cache: 'no-store' }),
  getTerm: (id: string, signal?: AbortSignal) =>
    apiClient.get<TermReference>(`/academic/terms/${encodeURIComponent(id)}`, { signal, cache: 'no-store' }),
  listCourseOfferings: (id: string, query: ReferenceQuery & { termId?: string }, signal?: AbortSignal) =>
    apiClient.get<ReferencePage<OfferingReference>>(`/academic/courses/${encodeURIComponent(id)}/offerings${queryString(query)}`, { signal, cache: 'no-store' }),
};
