import type {
  AcademicEnrollment,
  AcademicEnrollmentPage,
  AcademicSection,
  AcademicSectionPage,
  AcademicSectionStudent,
  AcademicSectionStudentPage,
  AcademicTeacherAssignment,
  AcademicTeacherAssignmentPage,
  EligibleAcademicSectionPage,
} from '../contracts/academicOperations';
import type { AcademicCatalogPage } from '../contracts/academicCatalog';
import { apiClient } from './apiClient';

export interface AcademicAssignmentCandidate { id: string; nameAr: string; nameEn: string }

export interface AcademicOperationsQuery {
  page?: number;
  pageSize?: number;
  search?: string;
  departmentId?: string;
  status?: AcademicSection['status'];
}

export interface AcademicSectionInput {
  courseOfferingId: string;
  code: string;
  capacity: number;
  schedule: AcademicSection['schedule'];
  enrollmentOpensAt: string | null;
  enrollmentClosesAt: string | null;
}

function queryString(query: AcademicOperationsQuery = {}) {
  const params = new URLSearchParams();
  for (const key of ['page', 'pageSize', 'search', 'departmentId', 'status'] as const) {
    const value = query[key];
    if (value !== undefined && String(value).trim()) params.set(key, String(value).trim());
  }
  return params.size ? `?${params}` : '';
}

const noStore = { cache: 'no-store' as RequestCache };

export const academicOperationsClient = {
  ensureDefaultSection: (offeringId: string, capacity: number) =>
    apiClient.post<AcademicSection>(`/academic/course-offerings/${encodeURIComponent(offeringId)}/default-section`, { capacity }),

  listCandidates: (offeringId: string, kind: 'teacher' | 'student',
      query: Pick<AcademicOperationsQuery, 'page' | 'pageSize' | 'search'>, signal?: AbortSignal) =>
    apiClient.get<AcademicCatalogPage<AcademicAssignmentCandidate>>(
      `/academic/course-offerings/${encodeURIComponent(offeringId)}/eligible-${kind}s${queryString(query)}`, { ...noStore, signal }),

  listSections: (query: AcademicOperationsQuery, signal?: AbortSignal) =>
    apiClient.get<AcademicSectionPage>(`/academic/sections${queryString(query)}`, { ...noStore, signal }),

  listMySections: (query?: Pick<AcademicOperationsQuery, 'page' | 'pageSize'>, signal?: AbortSignal) =>
    apiClient.get<AcademicSectionPage>(`/academic/sections/my${queryString(query)}`, { ...noStore, signal }),

  listAvailableSections: (query?: Pick<AcademicOperationsQuery, 'page' | 'pageSize' | 'search'>, signal?: AbortSignal) =>
    apiClient.get<EligibleAcademicSectionPage>(`/academic/sections/available${queryString(query)}`, { ...noStore, signal }),

  getSection: (sectionId: string, signal?: AbortSignal) =>
    apiClient.get<AcademicSection>(`/academic/sections/${encodeURIComponent(sectionId)}`, { ...noStore, signal }),

  createSection: (input: AcademicSectionInput) =>
    apiClient.post<AcademicSection>('/academic/sections', input),

  updateSection: (sectionId: string, input: Partial<AcademicSectionInput>) =>
    apiClient.patch<AcademicSection>(`/academic/sections/${encodeURIComponent(sectionId)}`, input),

  openSection: (sectionId: string) =>
    apiClient.post<AcademicSection>(`/academic/sections/${encodeURIComponent(sectionId)}/open`),

  closeSection: (sectionId: string) =>
    apiClient.post<AcademicSection>(`/academic/sections/${encodeURIComponent(sectionId)}/close`),

  listTeachers: (sectionId: string, query?: Pick<AcademicOperationsQuery, 'page' | 'pageSize'>, signal?: AbortSignal) =>
    apiClient.get<AcademicTeacherAssignmentPage>(
      `/academic/sections/${encodeURIComponent(sectionId)}/teachers${queryString(query)}`,
      { ...noStore, signal },
    ),

  assignTeacher: (sectionId: string, teacherUserId: string) =>
    apiClient.post(`/academic/sections/${encodeURIComponent(sectionId)}/teachers`, { teacherUserId }),

  unassignTeacher: (sectionId: string, teacherUserId: string) =>
    apiClient.delete(`/academic/sections/${encodeURIComponent(sectionId)}/teachers/${encodeURIComponent(teacherUserId)}`),

  listStudents: (sectionId: string, query?: Pick<AcademicOperationsQuery, 'page' | 'pageSize'>, signal?: AbortSignal) =>
    apiClient.get<AcademicSectionStudentPage>(
      `/academic/sections/${encodeURIComponent(sectionId)}/students${queryString(query)}`,
      { ...noStore, signal },
    ),

  adminEnrollStudent: (sectionId: string, studentUserId: string) =>
    apiClient.post(`/academic/sections/${encodeURIComponent(sectionId)}/enrollments`, { studentUserId }),

  adminEnrollStudentByEmail: (sectionId: string, email: string) =>
    apiClient.post(`/academic/sections/${encodeURIComponent(sectionId)}/enrollments/by-email`, { email }),

  adminCancelEnrollment: (enrollmentId: string, reason?: string) =>
    apiClient.delete(`/academic/enrollments/${encodeURIComponent(enrollmentId)}`, {
      body: JSON.stringify({ reason }),
    }),

  listMyEnrollments: (query?: Pick<AcademicOperationsQuery, 'page' | 'pageSize'>, signal?: AbortSignal) =>
    apiClient.get<AcademicEnrollmentPage>(`/students/me/academic-enrollments${queryString(query)}`, { ...noStore, signal }),

  enrollMyself: (sectionId: string) =>
    apiClient.post('/students/me/academic-enrollments', { sectionId }),

  cancelMyEnrollment: (enrollmentId: string) =>
    apiClient.delete(`/students/me/academic-enrollments/${encodeURIComponent(enrollmentId)}`),
};

export async function listAllMyEnrollments(signal?: AbortSignal): Promise<AcademicEnrollment[]> {
  const enrollments: AcademicEnrollment[] = [];
  let page = 1;
  let totalPages = 1;

  while (page <= totalPages) {
    const result = await academicOperationsClient.listMyEnrollments(
      { page, pageSize: 100 },
      signal,
    );
    enrollments.push(...result.data);
    totalPages = result.meta.totalPages;
    page += 1;
  }

  return enrollments;
}

export async function listAllMySections(signal?: AbortSignal): Promise<AcademicSection[]> {
  const sections: AcademicSection[] = [];
  let page = 1;
  let totalPages = 1;

  while (page <= totalPages) {
    const result = await academicOperationsClient.listMySections({ page, pageSize: 100 }, signal);
    sections.push(...result.data);
    totalPages = result.meta.totalPages;
    page += 1;
  }

  return sections;
}

export async function listAllStudentsInSection(
  sectionId: string,
  signal?: AbortSignal,
): Promise<AcademicSectionStudent[]> {
  const students: AcademicSectionStudent[] = [];
  let page = 1;
  let totalPages = 1;

  while (page <= totalPages) {
    const result = await academicOperationsClient.listStudents(
      sectionId,
      { page, pageSize: 100 },
      signal,
    );
    students.push(...result.data);
    totalPages = result.meta.totalPages;
    page += 1;
  }

  return students;
}

export async function listAllTeachersInSection(
  sectionId: string,
  signal?: AbortSignal,
): Promise<AcademicTeacherAssignment[]> {
  const teachers: AcademicTeacherAssignment[] = [];
  let page = 1;
  let totalPages = 1;

  while (page <= totalPages) {
    const result = await academicOperationsClient.listTeachers(
      sectionId,
      { page, pageSize: 100 },
      signal,
    );
    teachers.push(...result.data);
    totalPages = result.meta.totalPages;
    page += 1;
  }

  return teachers;
}
