import { apiRequest } from './apiClient';

export async function getNotifications() {
  return apiRequest<Array<{ id:string; type:string; title:string; body:string; status:string; readAt:string|null }>>('/academic/notifications/me');
}
export async function markNotificationRead(notificationId: string) {
  return apiRequest<{ id: string; readAt: string | null }>(`/academic/notifications/${encodeURIComponent(notificationId)}/read`, {
    method: 'POST',
    body: '{}',
  });
}
export async function getCalendarFeed() {
  return apiRequest<Array<{ id:string; title:string; description:string|null; startsAt:string; endsAt:string }>>('/academic/calendar/feed');
}
export async function createCalendarEvent(input:{title:string;description?:string;startsAt:string;endsAt:string;scopeType:'global'|'department'|'section';scopeId?:string}) {
  return apiRequest<{ id:string }>('/academic/calendar/events',{method:'POST',body:JSON.stringify(input)});
}
export async function getTicketInbox() {
  return apiRequest<Array<{ id:string; subject:string; description:string; status:string; priority:string }>>('/support/tickets/me');
}
export async function createSupportTicket(category:string,subject:string,description:string,priority:'low'|'normal'|'high'|'urgent') {
  return apiRequest<{ id:string }>('/support/tickets',{method:'POST',body:JSON.stringify({category,subject,description,priority})});
}
export async function getAlumniDirectory() {
  return apiRequest<Array<{ nameAr:string; nameEn:string; employmentStatus:string|null; employer:string|null; jobTitle:string|null }>>('/academic/alumni/directory');
}
export async function getAlumniProfile() {
  return apiRequest<{
    nameAr:string;
    nameEn:string;
    email:string;
    directoryVisible:boolean;
    employmentStatus:string|null;
    employer:string|null;
    jobTitle:string|null;
    linkedinUrl:string|null;
  }>('/academic/alumni/profile');
}
export async function updateAlumniProfile(input:{directoryVisible:boolean;employmentStatus?:string;employer?:string;jobTitle?:string;linkedinUrl?:string}) {
  return apiRequest<{ id:string }>('/academic/alumni/profile',{method:'POST',body:JSON.stringify(input)});
}
export async function getGpa() {
  return apiRequest<{calculated:boolean;gpa:number|null;scale?:number;count?:number;reason?:string}>('/students/me/gpa');
}

export async function getTicketList() {
  return apiRequest<Array<{ id:string; requesterUserId:string; subject:string; description:string; status:string; priority:string; assignedToUserId:string|null; resolution:string|null; createdAt:string }>>('/admin/support/tickets');
}
export async function updateAdminSupportTicket(ticketId: string, input: {
  status: string;
  priority: string;
  assignedToUserId?: string;
  resolution?: string;
}) {
  return apiRequest<{ id: string; status: string; priority: string }>(`/admin/support/tickets/${encodeURIComponent(ticketId)}`, {
    method: 'PUT',
    body: JSON.stringify(input),
  });
}

export async function broadcastAnnouncement(sectionId:string,title:string,body:string) {
  return apiRequest<{recipientCount:number}>('/academic/announcements',{method:'POST',body:JSON.stringify({sectionId,title,body})});
}

export async function createLearningModule(sectionId:string,titleAr:string,titleEn:string,displayOrder:number) {
  return apiRequest<{id:string}>('/academic/learning/modules',{method:'POST',body:JSON.stringify({sectionId,titleAr,titleEn,displayOrder})});
}
export async function publishLearningModule(moduleId:string) {
  return apiRequest<{id:string}>(`/academic/learning/modules/${moduleId}/publish`,{method:'POST',body:'{}'});
}
export async function createLearningLesson(moduleId:string,input:{titleAr:string;titleEn:string;contentType:'text'|'video'|'document'|'link';textContent?:string;privateObjectKey?:string;displayOrder:number}) {
  return apiRequest<{id:string}>(`/academic/learning/modules/${moduleId}/lessons`,{method:'POST',body:JSON.stringify(input)});
}
export async function publishLearningLesson(lessonId:string) {
  return apiRequest<{id:string}>(`/academic/learning/lessons/${lessonId}/publish`,{method:'POST',body:'{}'});
}

export interface InstructorLearningModule {
  id: string;
  sectionId: string;
  titleAr: string;
  titleEn: string;
  displayOrder: number;
  status: 'draft' | 'published';
}

export interface InstructorLearningLesson {
  id: string;
  moduleId: string;
  titleAr: string;
  titleEn: string;
  contentType: 'text' | 'video' | 'document' | 'link';
  displayOrder: number;
  status: 'draft' | 'published';
}

export async function getInstructorLearningModules(sectionId: string, signal?: AbortSignal) {
  return apiRequest<InstructorLearningModule[]>(
    `/academic/learning/sections/${encodeURIComponent(sectionId)}/manage/modules`,
    { signal },
  );
}

export async function getInstructorLearningLessons(moduleId: string, signal?: AbortSignal) {
  return apiRequest<InstructorLearningLesson[]>(
    `/academic/learning/modules/${encodeURIComponent(moduleId)}/manage/lessons`,
    { signal },
  );
}

export interface StudentLearningModule {
  id: string;
  sectionId: string;
  titleAr: string;
  titleEn: string;
  descriptionAr: string | null;
  descriptionEn: string | null;
  displayOrder: number;
}

export interface StudentLearningLesson {
  id: string;
  moduleId: string;
  titleAr: string;
  titleEn: string;
  contentType: 'text' | 'video' | 'document' | 'link';
  textContent: string | null;
  displayOrder: number;
  progressPercent: number;
}

export async function getStudentLearningModules(sectionId: string, signal?: AbortSignal) {
  return apiRequest<StudentLearningModule[]>(
    `/academic/learning/sections/${encodeURIComponent(sectionId)}/modules`,
    { signal },
  );
}

export async function getStudentLearningLessons(moduleId: string, signal?: AbortSignal) {
  return apiRequest<StudentLearningLesson[]>(
    `/academic/learning/modules/${encodeURIComponent(moduleId)}/lessons`,
    { signal },
  );
}

export async function saveStudentLearningProgress(lessonId: string, progressPercent: number) {
  return apiRequest<{ id: string; progressPercent: number; status: string }>(
    `/academic/learning/lessons/${encodeURIComponent(lessonId)}/progress`,
    { method: 'POST', body: JSON.stringify({ progressPercent }) },
  );
}

export async function uploadLearningMedia(
  moduleId: string,
  input: { titleAr: string; titleEn: string; displayOrder: number },
  file: File,
): Promise<InstructorLearningLesson> {
  const types: Record<string,string> = {
    pdf: 'application/pdf', mp4: 'video/mp4', webm: 'video/webm',
  };
  const extension = file.name.split('.').pop()?.toLowerCase() ?? '';
  const body = new FormData();
  body.append('titleAr', input.titleAr);
  body.append('titleEn', input.titleEn);
  body.append('displayOrder', String(input.displayOrder));
  body.append('file', new Blob([file], {
    type: file.type || types[extension] || '',
  }), file.name);
  const result = await apiRequest<{
    id: string; moduleId: string;
    contentType: 'document'|'video'; status: 'draft';
  }>(
    `/academic/learning/modules/${encodeURIComponent(moduleId)}/media-lessons`,
    { method: 'POST', body },
  );
  return { ...result, ...input };
}

export function getStudentLessonMedia(lessonId: string, signal?: AbortSignal) {
  return apiRequest<{url:string;contentType:string;expiresInSeconds:number}>(
    `/academic/learning/lessons/${encodeURIComponent(lessonId)}/media`,
    { signal, cache: 'no-store' },
  );
}
