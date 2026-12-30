import { apiRequest } from './apiClient';

export interface AssessmentQuestion {
  id: string;
  questionNumber: number;
  questionType: 'multiple_choice' | 'true_false' | 'short_answer';
  textAr: string;
  textEn: string;
  optionsAr: string[] | null;
  optionsEn: string[] | null;
  points: number;
}

export interface ExaminationAttemptBootstrap {
  attemptId: string;
  examId: string;
  startTime: string;
  durationMinutes: number;
  remainingSeconds: number;
  requiresProctoring: boolean;
  serverEndsAt: string;
  savedAnswers?: Array<{ questionId: string; answerPayload: Record<string, unknown> }>;
  questions: AssessmentQuestion[];
}

export interface ScheduledExamination {
  id: string;
  sectionId: string;
  titleAr: string;
  titleEn: string;
  type: 'quiz' | 'midterm' | 'final';
  durationMinutes: number;
  maxAttempts: number;
  totalMarks: number;
  startsAt: string;
  endsAt: string;
  status: string;
  requiresProctoring: boolean;
  instructions: Record<string, string[]> | null;
}

export async function listScheduledExaminations(): Promise<ScheduledExamination[]> {
  return apiRequest<ScheduledExamination[]>('/assessments/exams');
}

export interface PublishedExaminationResult {
  attemptId: string;
  examinationId: string;
  titleAr: string;
  titleEn: string;
  type: 'quiz' | 'midterm' | 'final';
  totalMarks: number;
  score: number | null;
  approvedAt: string | null;
  publishedAt: string | null;
}

export async function listPublishedExaminationResults(): Promise<PublishedExaminationResult[]> {
  return apiRequest<PublishedExaminationResult[]>('/assessments/results');
}

export async function getScheduledExamination(examId: string): Promise<ScheduledExamination> {
  return apiRequest<ScheduledExamination>(`/assessments/exams/${encodeURIComponent(examId)}`);
}

export async function listInstructorExaminations(): Promise<ScheduledExamination[]> {
  return apiRequest<ScheduledExamination[]>('/assessments/instructor/examinations');
}

export async function startExamination(
  examId: string,
  readiness: { camera: boolean; microphone: boolean; network: boolean },
): Promise<ExaminationAttemptBootstrap> {
  return apiRequest<ExaminationAttemptBootstrap>(`/assessments/exams/${examId}/start`, {
    method: 'POST',
    body: JSON.stringify({ consentAccepted: true, consentVersion: 'naba-proctoring-v1', readiness }),
  });
}

export async function saveExaminationAnswer(
  attemptId: string,
  questionId: string,
  answerPayload: Record<string, unknown>,
) {
  return apiRequest<{ saved: true; questionId: string; savedAt: string }>(
    `/assessments/attempts/${attemptId}/answer`,
    { method: 'PUT', body: JSON.stringify({ questionId, answerPayload }) },
  );
}

export async function submitExaminationAttempt(attemptId: string, answers?: Array<{questionId:string; answerPayload:Record<string,unknown>}>) {
  return apiRequest<{
    attemptId: string;
    submittedAt: string;
    status: string;
    scorePublished: boolean;
  }>(`/assessments/attempts/${attemptId}/submit`, { method: 'POST', body: JSON.stringify(answers ? {answers} : {}) });
}

export async function recordProctorEvent(
  attemptId: string,
  eventType: string,
  severity: 'info' | 'warning' | 'critical',
  details?: Record<string, unknown>,
) {
  return apiRequest<{ recorded: true }>(
    `/assessments/attempts/${attemptId}/proctor-events`,
    { method: 'POST', body: JSON.stringify({ eventType, severity, details }) },
  );
}

export async function createExamination(input: {
  sectionId: string;
  titleAr: string;
  titleEn: string;
  type: 'quiz' | 'midterm' | 'final';
  durationMinutes: number;
  maxAttempts: number;
  totalMarks: number;
  startsAt: string;
  endsAt: string;
  requiresProctoring: boolean;
}) {
  return apiRequest<{ id: string; status: string }>('/assessments/examinations', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function addExaminationQuestion(examId: string, input: {
  questionType: 'multiple_choice' | 'true_false' | 'short_answer';
  textAr: string;
  textEn: string;
  optionsAr?: string[];
  optionsEn?: string[];
  correctAnswer?: Record<string, unknown>;
  points: number;
  displayOrder: number;
}) {
  return apiRequest<{ id: string }>(`/assessments/examinations/${examId}/questions`, {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function scheduleExamination(examId: string) {
  return apiRequest<{ id: string; status: string }>(`/assessments/examinations/${examId}/schedule`, {
    method: 'POST',
    body: '{}',
  });
}

export async function createQuestionBank(input: {
  sectionId: string;
  titleAr: string;
  titleEn: string;
}) {
  return apiRequest<{ id: string }>('/assessments/question-banks', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function addBankQuestion(bankId: string, input: {
  questionType: 'multiple_choice' | 'true_false' | 'short_answer';
  textAr: string;
  textEn: string;
  optionsAr?: string[];
  optionsEn?: string[];
  correctAnswer?: Record<string, unknown>;
  points: number;
  displayOrder: number;
}) {
  return apiRequest<{ id: string }>(`/assessments/question-banks/${bankId}/questions`, {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export interface QuestionBankQuestion {
  id: string;
  bankId: string;
  questionType: 'multiple_choice' | 'true_false' | 'short_answer';
  textAr: string;
  textEn: string;
  optionsAr: string[] | null;
  optionsEn: string[] | null;
  points: number;
  displayOrder: number;
}

export interface InstructorQuestionBank {
  id: string;
  sectionId: string;
  titleAr: string;
  titleEn: string;
  questions: QuestionBankQuestion[];
}

export async function listQuestionBanks(sectionId: string) {
  return apiRequest<InstructorQuestionBank[]>(
    `/assessments/sections/${encodeURIComponent(sectionId)}/question-banks`,
  );
}

export async function getManualAnswers(attemptId: string) {
  return apiRequest<{
    attemptId: string;
    status: string;
    score: number | null;
    answers: Array<{
      answerId: string;
      questionId: string;
      question: { textAr: string; textEn: string; points: number };
      answerPayload: { text?: string };
      awardedPoints: number | null;
      graderNotes: string | null;
    }>;
  }>(`/assessments/attempts/${attemptId}/manual-grading`);
}

export async function gradeManualAnswer(answerId: string, awardedPoints: number, graderNotes?: string) {
  return apiRequest<{ graded: true; manualComplete: boolean }>(`/assessments/answers/${answerId}/grade`, {
    method: 'PUT',
    body: JSON.stringify({ awardedPoints, graderNotes }),
  });
}

export async function approveAttempt(attemptId: string) {
  return apiRequest<{ approved: true }>(`/assessments/attempts/${attemptId}/approve`, {
    method: 'POST',
    body: '{}',
  });
}

export async function publishExamination(examId: string) {
  return apiRequest<{ published: true }>(`/assessments/examinations/${examId}/publish`, {
    method: 'POST',
    body: '{}',
  });
}

export async function getProctorEvents(examId: string) {
  return apiRequest<Array<{
    id: string;
    attemptId: string;
    eventType: string;
    severity: 'info' | 'warning' | 'critical';
    details: Record<string, unknown> | null;
    reviewStatus: 'pending' | 'reviewed' | 'dismissed';
    occurredAt: string;
  }>>(`/assessments/examinations/${examId}/proctor-events`);
}

export async function reviewProctorEvent(eventId: string, reviewStatus: 'reviewed' | 'dismissed', reviewNotes?: string) {
  return apiRequest<{ reviewed: true }>(`/assessments/proctor-events/${eventId}/review`, {
    method: 'POST',
    body: JSON.stringify({ reviewStatus, reviewNotes }),
  });
}

export interface InstructorExamQuestion {
 id:string;questionType:'multiple_choice'|'true_false'|'short_answer';textAr:string;textEn:string;
 optionsAr:string[]|null;optionsEn:string[]|null;correctAnswer:Record<string,unknown>|null;points:number;displayOrder:number;
}
export function getInstructorExamination(examId:string){
 return apiRequest<{examination:ScheduledExamination;questions:InstructorExamQuestion[]}>(`/assessments/instructor/examinations/${encodeURIComponent(examId)}`,{cache:'no-store'});
}
export interface GradingAttempt {id:string;studentUserId:string;status:string;score:number|null;startedAt:string;serverEndsAt:string}
export function getExaminationAttempts(examId:string){
 return apiRequest<GradingAttempt[]>(`/assessments/examinations/${encodeURIComponent(examId)}/grading`,{cache:'no-store'});
}
