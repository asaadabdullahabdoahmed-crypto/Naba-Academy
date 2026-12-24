import { collectPages } from '../utils/collectPages';
import { buildQueryString } from '../utils/buildQueryString';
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
  return buildQueryString(
    query,
    ['page', 'pageSize', 'search', 'departmentId', 'status'],
  );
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

export async function listAllMyEnrollments(
  signal?: AbortSignal,
): Promise<AcademicEnrollment[]> {
  return collectPages(
    (page, pageSize) =>
      academicOperationsClient.listMyEnrollments(
        { page, pageSize },
        signal,
      ),
    signal,
  );
}

export async function listAllMySections(
  signal?: AbortSignal,
): Promise<AcademicSection[]> {
  return collectPages(
    (page, pageSize) =>
      academicOperationsClient.listMySections(
        { page, pageSize },
        signal,
      ),
    signal,
  );
}

export async function listAllStudentsInSection(
  sectionId: string, signal?: AbortSignal,
): Promise<AcademicSectionStudent[]> {
  return collectPages(
    (page, pageSize) =>
      academicOperationsClient.listStudents(
        sectionId, { page, pageSize },
        signal,
      ),
    signal,
  );
}

export async function listAllTeachersInSection(
  sectionId: string, signal?: AbortSignal,
): Promise<AcademicTeacherAssignment[]> {
  return collectPages(
    (page, pageSize) =>
      academicOperationsClient.listTeachers(
        sectionId, { page, pageSize },
        signal,
      ),
    signal,
  );
}
