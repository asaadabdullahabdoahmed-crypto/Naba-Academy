import { buildQueryString } from '../utils/buildQueryString';
import type {
  AcademicCatalogPage,
  AcademicCatalogQuery,
  CollegeCatalogDetail,
  CollegeCatalogItem,
  CredentialLevelCatalogItem,
  DepartmentCatalogDetail,
  DepartmentCatalogItem,
  ProgramCatalogDetail,
  ProgramCatalogItem,
  RecordedStudentAcademicPlacement,
  StudentAcademicPlacementResponse,
  UniversityCatalogItem,
} from '../contracts/academicCatalog';
import { apiClient } from './apiClient';

function queryString(query: AcademicCatalogQuery = {}): string {
  return buildQueryString(
    query,
    ['page', 'pageSize', 'search', 'universityId'],
    (value, key) => {
      if (value === undefined) return undefined;
      if (key === 'page' || key === 'pageSize') return String(value);
      if (key === 'search') return String(value).trim() || undefined;
      return value ? String(value) : undefined;
    },
  );
}

export const academicCatalogClient = {
  listUniversities: (query?: AcademicCatalogQuery, signal?: AbortSignal) =>
    apiClient.get<AcademicCatalogPage<UniversityCatalogItem>>(
      `/academic/universities${queryString(query)}`,
      { signal },
    ),

  getUniversity: (universityId: string, signal?: AbortSignal) =>
    apiClient.get<UniversityCatalogItem>(
      `/academic/universities/${encodeURIComponent(universityId)}`,
      { signal },
    ),

  listColleges: (query?: AcademicCatalogQuery, signal?: AbortSignal) =>
    apiClient.get<AcademicCatalogPage<CollegeCatalogItem>>(
      `/academic/colleges${queryString(query)}`,
      { signal },
    ),

  getCollege: (collegeId: string, signal?: AbortSignal) =>
    apiClient.get<CollegeCatalogDetail>(
      `/academic/colleges/${encodeURIComponent(collegeId)}`,
      { signal },
    ),

  listCredentialLevels: (query?: AcademicCatalogQuery, signal?: AbortSignal) =>
    apiClient.get<AcademicCatalogPage<CredentialLevelCatalogItem>>(
      `/academic/credential-levels${queryString(query)}`,
      { signal },
    ),

  listDepartments: (
    collegeId: string,
    query?: AcademicCatalogQuery,
    signal?: AbortSignal,
  ) =>
    apiClient.get<AcademicCatalogPage<DepartmentCatalogItem>>(
      `/academic/colleges/${encodeURIComponent(collegeId)}/departments${queryString(query)}`,
      { signal },
    ),

  listPrograms: (
    departmentId: string,
    query?: AcademicCatalogQuery,
    signal?: AbortSignal,
  ) =>
    apiClient.get<AcademicCatalogPage<ProgramCatalogItem>>(
      `/academic/departments/${encodeURIComponent(departmentId)}/programs${queryString(query)}`,
      { signal },
    ),

  getDepartment: (departmentId: string, signal?: AbortSignal) =>
    apiClient.get<DepartmentCatalogDetail>(
      `/academic/departments/${encodeURIComponent(departmentId)}`,
      { signal },
    ),

  getProgram: (programId: string, signal?: AbortSignal) =>
    apiClient.get<ProgramCatalogDetail>(
      `/academic/programs/${encodeURIComponent(programId)}`,
      { signal },
    ),

  getMyPlacement: (signal?: AbortSignal) =>
    apiClient.get<StudentAcademicPlacementResponse>(
      '/students/me/academic-placement',
      { signal },
    ),

  listMyPlacementHistory: (
    query?: AcademicCatalogQuery,
    signal?: AbortSignal,
  ) =>
    apiClient.get<AcademicCatalogPage<RecordedStudentAcademicPlacement>>(
      `/students/me/academic-placement-history${queryString(query)}`,
      { signal },
    ),
};
