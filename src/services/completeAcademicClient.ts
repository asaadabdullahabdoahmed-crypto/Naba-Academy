import { apiRequest } from './apiClient';

export async function submitAdmission(email: string, nationalId?: string, programId?: string) {
  return apiRequest<{ id: string }>('/academic/admissions', { method: 'POST', body: JSON.stringify({ email, nationalId, programId }) });
}

export async function submitPublicAdmission(email: string, nationalId: string, programId?: string) {
  return apiRequest<{ id: string }>('/public/admissions', { method: 'POST', body: JSON.stringify({ email, nationalId, programId }), skipCsrf: true });
}

export async function getPublicAdmissionStatus(applicationId: string, nationalId: string) {
  return apiRequest<{ id: string; status: string; submittedAt: string|null; decidedAt:string|null }>('/public/admissions/status', { method: 'POST', body: JSON.stringify({ applicationId, nationalId }), skipCsrf: true });
}

export async function decideAdmission(applicationId: string, status: 'accepted'|'rejected'|'waitlisted', notes?: string) {
  return apiRequest<{ id: string }>(`/academic/admissions/${applicationId}/decision`, { method: 'POST', body: JSON.stringify({ status, notes }) });
}

export async function postFinanceEntry(input: { studentUserId: string; entryType: 'charge'|'payment'|'adjustment'|'waiver'; amountMinor: number; currency: string; description: string; reference?: string }) {
  return apiRequest<{ id: string }>('/academic/finance/entries', { method: 'POST', body: JSON.stringify(input) });
}

export async function getFinanceBalance() {
  return apiRequest<{ studentUserId: string; balanceMinor: number; currency: string }>('/students/me/finance-balance');
}

export async function requestAcademicDocument(documentType: 'transcript'|'enrollment_letter'|'certificate'|'document') {
  return apiRequest<{ id: string; verificationCode: string }>('/academic/documents/request', { method: 'POST', body: JSON.stringify({ documentType }) });
}

export async function verifyAcademicDocument(code: string) {
  return apiRequest<{ verificationCode: string; documentType: string; issuedAt: string|null; status: string }>(`/academic/documents/verify/${encodeURIComponent(code)}`);
}

export async function sendAcademicMessage(recipientUserId: string, subject: string, body: string) {
  return apiRequest<{ id: string }>('/academic/messages', { method: 'POST', body: JSON.stringify({ recipientUserId, subject, body }) });
}

export async function getAcademicInbox() {
  return apiRequest<Array<{ id: string; senderUserId: string; subject: string; body: string; sentAt: string; readAt: string|null }>>('/academic/messages/inbox');
}

export async function openAcademicSurvey(input: { titleAr: string; titleEn: string; surveyType: string; closesAt?: string }) {
  return apiRequest<{ id: string }>('/academic/surveys', { method: 'POST', body: JSON.stringify(input) });
}

export async function respondAcademicSurvey(surveyId: string, answers: Record<string, unknown>) {
  return apiRequest<{ id: string }>(`/academic/surveys/${surveyId}/responses`, { method: 'POST', body: JSON.stringify({ answers }) });
}

export async function reserveLibraryResource(resourceId: string) {
  return apiRequest<{ id: string }>(`/academic/library/${resourceId}/reserve`, { method: 'POST', body: '{}' });
}

export async function listLibraryResources(search = '') {
  const query = search.trim() ? `?search=${encodeURIComponent(search.trim())}` : '';
  return apiRequest<Array<{
    id: string;
    titleAr: string;
    titleEn: string;
    resourceType: string;
    isbn: string | null;
    status: 'available';
  }>>(`/students/me/library/resources${query}`);
}

export async function submitGraduationClearance(requirements: Record<string, unknown>) {
  return apiRequest<{ id: string }>('/students/me/graduation-clearance', { method: 'POST', body: JSON.stringify({ requirements }) });
}

export async function getInstitutionalReport() {
  return apiRequest<{ users: number; admissions: number; financeEntries: number; documents: number; surveys: number; libraryReservations: number; graduationClearances: number }>('/academic/reports/summary');
}

export async function listAdministrationUsers() {
  return apiRequest<Array<{ id:string; email:string; accountStatus:string; emailVerifiedAt:string|null; roles:Array<{code:string;nameEn?:string;nameAr?:string;scopeType:string;scopeId:string|null}> }>>('/admin/users');
}

export async function listAdministrationAuditEvents() {
  return apiRequest<Array<{ id:string; actorUserId:string; action:string; entityType:string; entityId:string|null; details:unknown; occurredAt:string }>>('/admin/audit');
}
