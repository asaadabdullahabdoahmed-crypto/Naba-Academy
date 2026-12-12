import { apiRequest } from './apiClient';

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

export async function listMyAttendance() {
  return apiRequest<StudentAttendanceRecord[]>('/academic/attendance/me');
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

export async function listInstructorAttendance(sectionId: string) {
  return apiRequest<InstructorAttendanceSession[]>(
    `/academic/attendance/sections/${encodeURIComponent(sectionId)}`,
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
