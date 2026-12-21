import { apiRequest } from './apiClient';

export interface AcademicAssignmentSummary {
  id: string;
  sectionId: string;
  titleAr: string;
  titleEn: string;
  briefAr: string;
  briefEn: string;
  dueAt: string;
  maxPoints: number;
  allowLate: boolean;
  status: 'draft' | 'published' | 'closed';
  createdAt: string;
  section: {
    id: string;
    code: string;
    course: { id: string; code: string; nameAr: string; nameEn: string };
    term: { id: string; code: string; nameAr: string; nameEn: string };
  };
}

export interface StudentAcademicAssignment extends AcademicAssignmentSummary {
  submission: {
    id: string;
    status: 'submitted' | 'graded' | 'returned';
    awardedPoints: number | null;
    feedback: string | null;
    submittedAt: string;
    gradedAt: string | null;
  } | null;
}

export interface AcademicAssignmentSubmission {
  id: string;
  studentUserId: string;
  studentNameAr: string;
  studentNameEn: string;
  status: 'submitted' | 'graded' | 'returned';
  awardedPoints: number | null;
  feedback: string | null;
  submittedAt: string;
  gradedAt: string | null;
}

export async function listInstructorAssignments(sectionId: string, signal?: AbortSignal) {
  return apiRequest<AcademicAssignmentSummary[]>(
    `/academic/sections/${encodeURIComponent(sectionId)}/assignments`,
    { signal },
  );
}

export async function listMyAssignments(signal?: AbortSignal) {
  return apiRequest<StudentAcademicAssignment[]>('/students/me/academic-assignments', { signal });
}

export async function listAssignmentSubmissions(assignmentId: string, signal?: AbortSignal) {
  return apiRequest<AcademicAssignmentSubmission[]>(
    `/academic/assignments/${encodeURIComponent(assignmentId)}/submissions`,
    { signal },
  );
}

export async function createAssignment(input: {
  sectionId: string;
  titleAr: string;
  titleEn: string;
  briefAr: string;
  briefEn: string;
  dueAt: string;
  maxPoints: number;
  allowLate: boolean;
}) {
  return apiRequest<{ id: string }>('/academic/assignments', { method: 'POST', body: JSON.stringify(input) });
}

export async function publishAssignment(assignmentId: string) {
  return apiRequest<{ id: string }>(`/academic/assignments/${assignmentId}/publish`, { method: 'POST', body: '{}' });
}

export async function gradeAssignmentSubmission(
  submissionId: string,
  awardedPoints: number,
  feedback?: string,
) {
  return apiRequest<{ id: string; status: string }>(
    `/academic/assignment-submissions/${encodeURIComponent(submissionId)}/grade`,
    {
      method: 'PUT',
      body: JSON.stringify({ awardedPoints, feedback }),
    },
  );
}

export async function submitAssignment(assignmentId: string, privateObjectKey: string) {
  return apiRequest<{ id: string }>(`/academic/assignments/${assignmentId}/submissions`, {
    method: 'POST',
    body: JSON.stringify({ privateObjectKey }),
  });
}

export async function createAssignmentUploadUrl(assignmentId: string, fileName: string, contentType: string) {
  return apiRequest<{ key: string; uploadUrl: string; expiresInSeconds: number }>(
    `/academic/assignments/${assignmentId}/upload`,
    { method: 'POST', body: JSON.stringify({ fileName, contentType }) },
  );
}

export async function createSubmissionDownloadUrl(submissionId: string) {
  return apiRequest<{ key: string; downloadUrl: string; expiresInSeconds: number }>(
    `/academic/assignment-submissions/${submissionId}/download`,
  );
}

export async function createAttendanceSession(sectionId: string, startsAt: string) {
  return apiRequest<{ id: string }>('/academic/attendance/sessions', {
    method: 'POST',
    body: JSON.stringify({ sectionId, startsAt }),
  });
}

export interface StudentAttendanceRecord {
  id: string;
  sessionId: string;
  sectionId: string;
  startsAt: string;
  closedAt: string | null;
  status: 'present' | 'late' | 'absent' | 'excused';
  notes: string | null;
  recordedAt: string;
}

export async function listMyAttendance(signal?: AbortSignal) {
  return apiRequest<StudentAttendanceRecord[]>('/academic/attendance/me', { signal });
}

export interface InstructorAttendanceSession {
  id: string;
  sectionId: string;
  startsAt: string;
  closedAt: string | null;
  records: Array<{
    id: string;
    studentUserId: string;
    studentNameAr: string;
    studentNameEn: string;
    status: 'present' | 'late' | 'absent' | 'excused';
    notes: string | null;
    recordedAt: string;
  }>;
}

export async function listInstructorAttendance(sectionId: string, signal?: AbortSignal) {
  return apiRequest<InstructorAttendanceSession[]>(
    `/academic/attendance/sections/${encodeURIComponent(sectionId)}`,
    { signal },
  );
}

export async function closeAttendanceSession(sessionId: string) {
  return apiRequest<{ id: string; closedAt: string }>(
    `/academic/attendance/sessions/${encodeURIComponent(sessionId)}/close`,
    { method: 'POST', body: '{}' },
  );
}

export async function recordAttendance(sessionId: string, studentUserId: string, status: 'present'|'late'|'absent'|'excused', notes?: string) {
  return apiRequest<{ id: string }>(`/academic/attendance/sessions/${sessionId}/records`, {
    method: 'POST',
    body: JSON.stringify({ studentUserId, status, notes }),
  });
}

export async function createAppeal(academicRecordId: string, reason: string) {
  return apiRequest<{ id: string }>('/academic/appeals', {
    method: 'POST',
    body: JSON.stringify({ academicRecordId, reason }),
  });
}

export async function listMyAppeals() {
  return apiRequest<Array<{
    id: string;
    academicRecordId: string;
    reason: string;
    status: string;
    decisionNotes: string | null;
    createdAt: string;
  }>>('/academic/appeals/me');
}

export interface AcademicGradeAppeal {
  id: string;
  studentUserId: string;
  academicRecordId: string;
  reason: string;
  status: 'submitted' | 'under_review' | 'accepted' | 'rejected' | 'resolved';
  reviewedByUserId: string | null;
  decisionNotes: string | null;
  submittedAt: string;
  resolvedAt: string | null;
  createdAt: string;
}

export async function listAppealsForReview(signal?: AbortSignal) {
  return apiRequest<AcademicGradeAppeal[]>('/academic/appeals', { signal });
}

export async function reviewAcademicAppeal(
  appealId: string,
  status: 'accepted' | 'rejected' | 'resolved',
  decisionNotes?: string,
) {
  return apiRequest<Pick<AcademicGradeAppeal, 'id' | 'status' | 'decisionNotes' | 'resolvedAt'>>(
    `/academic/appeals/${encodeURIComponent(appealId)}/review`,
    { method: 'POST', body: JSON.stringify({ status, decisionNotes }) },
  );
}

export interface AcademicIntegrityViolation {
  id: string;
  studentUserId: string;
  sectionId: string | null;
  attemptId: string | null;
  violationType: string;
  description: string;
  status: 'reported' | 'under_review' | 'confirmed' | 'dismissed' | 'resolved';
  reportedByUserId: string;
  reviewedByUserId: string | null;
  decisionNotes: string | null;
  reportedAt: string;
  resolvedAt: string | null;
}

export async function listViolationsForReview(signal?: AbortSignal) {
  return apiRequest<AcademicIntegrityViolation[]>('/academic/violations', { signal });
}

export async function reviewAcademicViolation(
  violationId: string,
  status: 'under_review' | 'confirmed' | 'dismissed' | 'resolved',
  decisionNotes?: string,
) {
  return apiRequest<
    Pick<AcademicIntegrityViolation, 'id' | 'status' | 'decisionNotes' | 'resolvedAt'>
  >(`/academic/violations/${encodeURIComponent(violationId)}/review`, {
    method: 'POST',
    body: JSON.stringify({ status, decisionNotes }),
  });
}

export async function reportViolation(input: {
  studentUserId: string;
  sectionId?: string;
  attemptId?: string;
  violationType: string;
  description: string;
}) {
  return apiRequest<{ id: string }>('/academic/violations', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}
