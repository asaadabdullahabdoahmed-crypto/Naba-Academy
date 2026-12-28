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

export async function listAdministrationAdmissions() {
  return apiRequest<Array<{
    id: string;
    email: string;
    programId: string | null;
    status: 'draft' | 'submitted' | 'accepted' | 'rejected' | 'waitlisted';
    submittedAt: string | null;
    decidedAt: string | null;
    decisionNotes: string | null;
    updatedAt: string;
  }>>('/admin/admissions');
}

export async function postFinanceEntry(input: { studentUserId: string; entryType: 'charge'|'payment'|'adjustment'|'waiver'; amountMinor: number; currency: string; description: string; reference?: string }) {
  return apiRequest<{ id: string }>('/academic/finance/entries', { method: 'POST', body: JSON.stringify(input) });
}

export async function listAdministrationFinanceEntries() {
  return apiRequest<Array<{
    id: string;
    studentUserId: string;
    studentEmail: string | null;
    entryType: 'charge' | 'payment' | 'adjustment' | 'waiver';
    amountMinor: string;
    currency: string;
    description: string;
    reference: string | null;
    postedAt: string;
    voidedAt: string | null;
  }>>('/admin/finance/entries');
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

export interface AcademicMessage {
  id: string;
  senderUserId: string;
  recipientUserId: string;
  subject: string;
  body: string;
  sentAt: string;
  readAt: string | null;
}

export async function getAcademicInbox(signal?: AbortSignal) {
  return apiRequest<AcademicMessage[]>('/academic/messages/inbox', { signal });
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

export async function listMyLibraryReservations() {
  return apiRequest<Array<{
    id: string;
    status: 'reserved' | 'fulfilled' | 'cancelled' | 'expired';
    reservedAt: string;
    fulfilledAt: string | null;
    cancelledAt: string | null;
    resourceId: string;
    titleAr: string;
    titleEn: string;
    resourceType: string;
    isbn: string | null;
  }>>('/students/me/library/reservations');
}

export async function listAdminLibraryResources(search = '') {
  const query = search.trim() ? `?search=${encodeURIComponent(search.trim())}` : '';
  return apiRequest<Array<{
    id: string;
    titleAr: string;
    titleEn: string;
    resourceType: string;
    isbn: string | null;
    status: string;
    createdAt: string;
  }>>(`/admin/library/resources${query}`);
}

export async function createAdminLibraryResource(input: {
  titleAr: string;
  titleEn: string;
  resourceType: string;
  isbn?: string;
}) {
  return apiRequest<{ id: string; status: string }>('/admin/library/resources', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function submitGraduationClearance(requirements: Record<string, unknown>) {
  return apiRequest<{ id: string }>('/students/me/graduation-clearance', { method: 'POST', body: JSON.stringify({ requirements }) });
}

export async function getInstitutionalReport() {
  return apiRequest<{ users: number; admissions: number; financeEntries: number; documents: number; surveys: number; libraryReservations: number; graduationClearances: number }>('/academic/reports/summary');
}

export async function listAdministrationUsers(query: { search?: string; role?: 'system_admin' | 'college_dean' | 'department_head' | 'instructor' | 'student' } = {}, signal?: AbortSignal) {
  const params = new URLSearchParams();
  if (query.search?.trim()) params.set('search', query.search.trim());
  if (query.role) params.set('role', query.role);
  const suffix = params.size ? `?${params.toString()}` : '';
  return apiRequest<Array<{ id:string; email:string; nameAr?:string; nameEn?:string; accountStatus:string; emailVerifiedAt:string|null; roles:Array<{code:string;nameEn?:string;nameAr?:string;scopeType:string;scopeId:string|null;scopeNameAr?:string|null;scopeNameEn?:string|null}> }>>('/admin/users' + suffix, { signal, cache: 'no-store' });
}

export async function getAdministrationUser(userId: string) {
  return apiRequest<{ id:string; email:string; nameAr?:string; nameEn?:string; accountStatus:string; emailVerifiedAt:string|null; roles:Array<{code:string;nameEn?:string;nameAr?:string;scopeType:string;scopeId:string|null;scopeNameAr?:string|null;scopeNameEn?:string|null}> }>(`/admin/users/${encodeURIComponent(userId)}`);
}

export async function updateAdministrationUserStatus(userId: string, status: 'active' | 'disabled') {
  return apiRequest<{ id: string; accountStatus: 'active' | 'disabled' }>(`/admin/users/${encodeURIComponent(userId)}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ status }),
  });
}

export type AdministrationRoleCode = 'system_admin' | 'department_head' | 'instructor' | 'student';
export type AdministrationScopeType = 'global' | 'department' | 'program' | 'course_offering';

export interface AdministrationRoleAssignmentInput {
  roleCode: AdministrationRoleCode;
  scopeType: AdministrationScopeType;
  scopeId: string | null;
}

export async function assignAdministrationUserRole(userId: string, input: AdministrationRoleAssignmentInput) {
  return apiRequest<{ id: string; roleCode: AdministrationRoleCode; scopeType: AdministrationScopeType; scopeId: string | null }>(`/admin/users/${encodeURIComponent(userId)}/roles`, {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function revokeAdministrationUserRole(userId: string, input: AdministrationRoleAssignmentInput) {
  return apiRequest<{ id: string; roleCode: AdministrationRoleCode; scopeType: AdministrationScopeType; scopeId: string | null; revoked: true }>(`/admin/users/${encodeURIComponent(userId)}/roles`, {
    method: 'DELETE',
    body: JSON.stringify(input),
  });
}

export async function listAdministrationRolePermissions() {
  return apiRequest<Array<{
    roleCode: string;
    permissions: Array<{ code: string; nameEn: string; nameAr: string }>;
  }>>('/admin/roles/permissions');
}

export async function listAdministrationAuditEvents() {
  return apiRequest<Array<{ id:string; actorUserId:string; action:string; entityType:string; entityId:string|null; details:unknown; occurredAt:string }>>('/admin/audit');
}

export async function createAdministrationAccount(input: {
  email: string; fullNameAr: string; fullNameEn: string; nationalId?: string; phone?: string;
  mode: 'direct' | 'invite'; password?: string;
}) {
  return apiRequest<{id:string; accountStatus:string; mode:string; deliveryConfirmed:boolean}>('/admin/users', {
    method: 'POST', body: JSON.stringify(input),
  });
}

/** Explicit administrator approval of the fixed instructor teaching policy. */
export function enableInstructorTeaching() {
  return apiRequest<{ added: number; alreadyPresent: number }>('/admin/roles/instructor/teaching-permissions', {
    method: 'POST', body: JSON.stringify({ policyVersion: 'instructor-teaching-v1' }),
  });
}
