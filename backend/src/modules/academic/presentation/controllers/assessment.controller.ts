import { RequireGlobalAdmin } from '../../../identity/presentation/decorators/global-admin.decorator';
import { Body, Controller, ForbiddenException, Get, Header, Param, ParseUUIDPipe, Post, Put, Req, UseGuards } from '@nestjs/common';
import { Request } from 'express';
import { AssessmentService } from '../../application/assessment.service';
import { CurrentUser } from '../../../identity/presentation/decorators/current-user.decorator';
import { Roles } from '../../../identity/presentation/decorators/roles.decorator';
import { Permissions } from '../../../identity/presentation/decorators/permissions.decorator';
import { RolesGuard } from '../../../identity/presentation/guards/roles.guard';
import { SessionAuthGuard } from '../../../identity/presentation/guards/session-auth.guard';
import { UserEntity } from '../../../identity/infrastructure/persistence/entities/user.entity';
import {
  CreateExaminationDto,
  CreateQuestionBankDto,
  StartExaminationDto,
  IdentityReviewDto,
  CreateQuestionDto,
  ManualGradeDto,
  ProctorEventDto,
  ProctorReviewDto,
  SaveAnswerDto,
  SubmitAttemptDto,
} from '../dto/assessment.dto';
import { ProctoringGateway } from '../proctoring.gateway';
import { extractSessionToken } from '../../../identity/infrastructure/security/cookie.config';

@Controller()
@UseGuards(SessionAuthGuard, RolesGuard)
export class AssessmentController {
  constructor(
    private readonly assessments: AssessmentService,
    private readonly proctoring: ProctoringGateway,
  ) {}

  @Post('assessments/proctoring-ticket')
  @Roles('student', 'instructor', 'department_head', 'system_admin')
  @Header('Cache-Control', 'no-store')
  issueProctoringTicket(@Req() request: Request) {
    const rawSessionToken = extractSessionToken(request);
    if (!rawSessionToken) throw new ForbiddenException('Authentication required');
    return this.proctoring.issueTicket(rawSessionToken);
  }

  @Get('assessments/exams')
  @Roles('student')
  @Header('Cache-Control', 'no-store')
  list(@CurrentUser() user: UserEntity) {
    return this.assessments.listForStudent(user);
  }

  @Get('assessments/results')
  @Roles('student')
  @Header('Cache-Control', 'no-store')
  listResults(@CurrentUser() user: UserEntity) {
    return this.assessments.listPublishedResultsForStudent(user);
  }

  @Get('assessments/exams/:examId')
  @Roles('student')
  @Header('Cache-Control', 'no-store')
  getExam(
    @Param('examId', new ParseUUIDPipe({ version: '4' })) examId: string,
    @CurrentUser() user: UserEntity,
  ) {
    return this.assessments.getForStudent(examId, user);
  }

  @Get('assessments/instructor/examinations')
  @Roles('instructor')
  @Permissions('academic.assessments.manage')
  @Header('Cache-Control', 'no-store')
  listInstructor(@CurrentUser() user: UserEntity) {
    return this.assessments.listForInstructor(user);
  }

  @Get('assessments/instructor/examinations/:examId')
  @Roles('instructor')
  @Permissions('academic.assessments.manage')
  @Header('Cache-Control', 'no-store')
  instructorDetail(
    @Param('examId', new ParseUUIDPipe({ version: '4' })) examId: string,
    @CurrentUser() user: UserEntity,
  ) { return this.assessments.getInstructorExamination(examId, user); }

  @Post('assessments/exams/:examId/start')
  @Roles('student')
  start(
    @Param('examId', new ParseUUIDPipe({ version: '4' })) examId: string,
    @Body() dto: StartExaminationDto,
    @CurrentUser() user: UserEntity,
  ) {
    return this.assessments.startAttempt(examId, dto, user);
  }

  @Put('assessments/attempts/:attemptId/answer')
  @Roles('student')
  saveAnswer(
    @Param('attemptId', new ParseUUIDPipe({ version: '4' })) attemptId: string,
    @Body() dto: SaveAnswerDto,
    @CurrentUser() user: UserEntity,
  ) {
    return this.assessments.saveAnswer(attemptId, dto, user);
  }

  @Post('assessments/attempts/:attemptId/submit')
  @Roles('student')
  submit(
    @Param('attemptId', new ParseUUIDPipe({ version: '4' })) attemptId: string,
    @Body() dto: SubmitAttemptDto,
    @CurrentUser() user: UserEntity,
  ) {
    return this.assessments.submitAttempt(attemptId, user, dto);
  }

  @Post('assessments/attempts/:attemptId/proctor-events')
  @Roles('student')
  recordEvent(
    @Param('attemptId', new ParseUUIDPipe({ version: '4' })) attemptId: string,
    @Body() dto: ProctorEventDto,
    @CurrentUser() user: UserEntity,
  ) {
    return this.assessments.recordProctorEvent(attemptId, dto, user);
  }

  @Post('assessments/examinations')
  @Roles('instructor')
  @Permissions('academic.assessments.manage')
  createExamination(@Body() dto: CreateExaminationDto, @CurrentUser() user: UserEntity) {
    return this.assessments.createExamination(dto, user);
  }

  @Post('assessments/examinations/:examId/questions')
  @Roles('instructor')
  @Permissions('academic.assessments.manage')
  addQuestion(
    @Param('examId', new ParseUUIDPipe({ version: '4' })) examId: string,
    @Body() dto: CreateQuestionDto,
    @CurrentUser() user: UserEntity,
  ) {
    return this.assessments.addExaminationQuestion(examId, dto, user);
  }

  @Post('assessments/examinations/:examId/schedule')
  @Roles('instructor')
  @Permissions('academic.assessments.manage')
  schedule(
    @Param('examId', new ParseUUIDPipe({ version: '4' })) examId: string,
    @CurrentUser() user: UserEntity,
  ) {
    return this.assessments.scheduleExamination(examId, user);
  }

  @Post('assessments/question-banks')
  @Roles('instructor')
  @Permissions('academic.assessments.manage')
  createBank(@Body() dto: CreateQuestionBankDto, @CurrentUser() user: UserEntity) {
    return this.assessments.createQuestionBank(dto.sectionId, dto.titleAr, dto.titleEn, user);
  }

  @Post('assessments/question-banks/:bankId/questions')
  @Roles('instructor')
  @Permissions('academic.assessments.manage')
  addBankQuestion(
    @Param('bankId', new ParseUUIDPipe({ version: '4' })) bankId: string,
    @Body() dto: CreateQuestionDto,
    @CurrentUser() user: UserEntity,
  ) {
    return this.assessments.addBankQuestion(bankId, dto, user);
  }

  @Get('assessments/sections/:sectionId/question-banks')
  @Roles('instructor')
  @Permissions('academic.assessments.manage')
  listQuestionBanks(
    @Param('sectionId', new ParseUUIDPipe({ version: '4' })) sectionId: string,
    @CurrentUser() user: UserEntity,
  ) {
    return this.assessments.listQuestionBanks(sectionId, user);
  }

  @Get('assessments/examinations/:examId/grading')
  @Roles('instructor')
  @Permissions('academic.grades.manage')
  listGrading(
    @Param('examId', new ParseUUIDPipe({ version: '4' })) examId: string,
    @CurrentUser() user: UserEntity,
  ) {
    return this.assessments.listGradingAttempts(examId, user);
  }

  @Get('assessments/attempts/:attemptId/manual-grading')
  @Roles('instructor')
  @Permissions('academic.grades.manage')
  getManualAnswers(
    @Param('attemptId', new ParseUUIDPipe({ version: '4' })) attemptId: string,
    @CurrentUser() user: UserEntity,
  ) {
    return this.assessments.getManualAnswers(attemptId, user);
  }

  @Put('assessments/answers/:answerId/grade')
  @Roles('instructor')
  @Permissions('academic.grades.manage')
  gradeAnswer(
    @Param('answerId', new ParseUUIDPipe({ version: '4' })) answerId: string,
    @Body() dto: ManualGradeDto,
    @CurrentUser() user: UserEntity,
  ) {
    return this.assessments.gradeManualAnswer(answerId, dto.awardedPoints, dto.graderNotes, user);
  }

  @Post('assessments/attempts/:attemptId/approve')
  @Roles('instructor')
  @Permissions('academic.grades.manage')
  approveAttempt(
    @Param('attemptId', new ParseUUIDPipe({ version: '4' })) attemptId: string,
    @CurrentUser() user: UserEntity,
  ) {
    return this.assessments.approveAttempt(attemptId, user);
  }

  @Post('assessments/examinations/:examId/publish')
  @Roles('instructor')
  @Permissions('academic.assessments.manage')
  publish(
    @Param('examId', new ParseUUIDPipe({ version: '4' })) examId: string,
    @CurrentUser() user: UserEntity,
  ) {
    return this.assessments.publishExamination(examId, user);
  }

  @Get('assessments/examinations/:examId/proctor-events')
  @Roles('instructor')
  @Permissions('academic.assessments.manage')
  proctorEvents(
    @Param('examId', new ParseUUIDPipe({ version: '4' })) examId: string,
    @CurrentUser() user: UserEntity,
  ) {
    return this.assessments.listProctorEvents(examId, user);
  }

  @Post('assessments/proctor-events/:eventId/review')
  @Roles('instructor')
  @Permissions('academic.assessments.manage')
  reviewProctorEvent(
    @Param('eventId', new ParseUUIDPipe({ version: '4' })) eventId: string,
    @Body() dto: ProctorReviewDto,
    @CurrentUser() user: UserEntity,
  ) {
    return this.assessments.reviewProctorEvent(eventId, dto.reviewStatus, dto.reviewNotes, user);
  }

  @Post('assessments/attempts/:attemptId/identity-review')
  @Roles('department_head', 'system_admin')
  @Permissions('academic.assessments.manage')
  reviewIdentity(
    @Param('attemptId', new ParseUUIDPipe({ version: '4' })) attemptId: string,
    @Body() dto: IdentityReviewDto,
    @CurrentUser() user: UserEntity,
  ) {
    return this.assessments.reviewIdentity(attemptId, dto.status, dto.reviewNotes, user);
  }

  @Post('assessments/privacy/purge-expired')
  @Roles('system_admin')
  @RequireGlobalAdmin()
  @Permissions('academic.security.manage')
  purgeExpired(@CurrentUser() user: UserEntity) {
    return this.assessments.purgeExpiredProctorEvents(user);
  }
}
