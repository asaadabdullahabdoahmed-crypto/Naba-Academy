import { Body, Controller, Get, Header, Param, ParseUUIDPipe, Post, Put, UseGuards } from '@nestjs/common';
import { AcademicWorkflowService } from '../../application/academic-workflow.service';
import { CurrentUser } from '../../../identity/presentation/decorators/current-user.decorator';
import { Roles } from '../../../identity/presentation/decorators/roles.decorator';
import { Permissions } from '../../../identity/presentation/decorators/permissions.decorator';
import { RolesGuard } from '../../../identity/presentation/guards/roles.guard';
import { SessionAuthGuard } from '../../../identity/presentation/guards/session-auth.guard';
import { UserEntity } from '../../../identity/infrastructure/persistence/entities/user.entity';
import {
  CreateAssignmentDto, SubmitAssignmentDto, GradeAssignmentDto,
  CreateAttendanceSessionDto, RecordAttendanceDto, CreateAppealDto,
  ReviewAppealDto, CreateViolationDto, ReviewViolationDto,
  CreateAssignmentUploadDto,
} from '../dto/academic-workflow.dto';

@Controller()
@UseGuards(SessionAuthGuard, RolesGuard)
export class AcademicWorkflowController {
  constructor(private readonly workflows: AcademicWorkflowService) {}

  @Get('academic/sections/:sectionId/assignments')
  @Roles('instructor')
  @Permissions('academic.sections.read')
  @Header('Cache-Control', 'no-store')
  listInstructorAssignments(
    @Param('sectionId', new ParseUUIDPipe({ version: '4' })) sectionId: string,
    @CurrentUser() user: UserEntity,
  ) {
    return this.workflows.listInstructorAssignments(sectionId, user);
  }

  @Get('students/me/academic-assignments')
  @Roles('student')
  @Header('Cache-Control', 'no-store')
  listMyAssignments(@CurrentUser() user: UserEntity) {
    return this.workflows.listMyAssignments(user);
  }

  @Get('academic/assignments/:assignmentId/submissions')
  @Roles('instructor')
  @Permissions('academic.grades.manage')
  @Header('Cache-Control', 'no-store')
  listAssignmentSubmissions(
    @Param('assignmentId', new ParseUUIDPipe({ version: '4' })) assignmentId: string,
    @CurrentUser() user: UserEntity,
  ) {
    return this.workflows.listAssignmentSubmissions(assignmentId, user);
  }

  @Post('academic/assignments')
  @Roles('instructor')
  @Permissions('academic.sections.read')
  createAssignment(@Body() dto: CreateAssignmentDto, @CurrentUser() user: UserEntity) {
    return this.workflows.createAssignment(dto, user);
  }

  @Post('academic/assignments/:assignmentId/publish')
  @Roles('instructor')
  @Permissions('academic.sections.read')
  publishAssignment(@Param('assignmentId', new ParseUUIDPipe({ version: '4' })) id: string, @CurrentUser() user: UserEntity) {
    return this.workflows.publishAssignment(id, user);
  }

  @Post('academic/assignments/:assignmentId/submissions')
  @Roles('student')
  submitAssignment(
    @Param('assignmentId', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() dto: SubmitAssignmentDto,
    @CurrentUser() user: UserEntity,
  ) {
    return this.workflows.submitAssignment(id, dto.privateObjectKey, user);
  }

  @Post('academic/assignments/:assignmentId/upload')
  @Roles('student')
  createAssignmentUpload(
    @Param('assignmentId', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() dto: CreateAssignmentUploadDto,
    @CurrentUser() user: UserEntity,
  ) {
    return this.workflows.createAssignmentUploadUrl(id, dto.fileName, dto.contentType, user);
  }

  @Get('academic/assignment-submissions/:submissionId/download')
  @Roles('student', 'instructor')
  createSubmissionDownload(
    @Param('submissionId', new ParseUUIDPipe({ version: '4' })) id: string,
    @CurrentUser() user: UserEntity,
  ) {
    return this.workflows.createSubmissionDownloadUrl(id, user);
  }

  @Put('academic/assignment-submissions/:submissionId/grade')
  @Roles('instructor')
  @Permissions('academic.grades.manage')
  gradeSubmission(
    @Param('submissionId', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() dto: GradeAssignmentDto,
    @CurrentUser() user: UserEntity,
  ) {
    return this.workflows.gradeSubmission(id, dto.awardedPoints, dto.feedback, user);
  }

  @Post('academic/attendance/sessions')
  @Roles('instructor')
  @Permissions('academic.sections.read')
  createAttendanceSession(@Body() dto: CreateAttendanceSessionDto, @CurrentUser() user: UserEntity) {
    return this.workflows.createAttendanceSession(dto.sectionId, dto.startsAt, user);
  }

  @Post('academic/attendance/sessions/:sessionId/records')
  @Roles('instructor')
  @Permissions('academic.sections.read')
  recordAttendance(
    @Param('sessionId', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() dto: RecordAttendanceDto,
    @CurrentUser() user: UserEntity,
  ) {
    return this.workflows.recordAttendance(id, dto.studentUserId, dto.status, dto.notes, user);
  }

  @Post('academic/attendance/sessions/:sessionId/close')
  @Roles('instructor')
  @Permissions('academic.sections.read')
  closeAttendanceSession(@Param('sessionId', new ParseUUIDPipe({ version: '4' })) id: string, @CurrentUser() user: UserEntity) {
    return this.workflows.closeAttendanceSession(id, user);
  }

  @Get('academic/attendance/me')
  @Roles('student')
  listStudentAttendance(@CurrentUser() user: UserEntity) {
    return this.workflows.listStudentAttendance(user);
  }

  @Get('academic/attendance/sections/:sectionId')
  @Roles('instructor')
  @Permissions('academic.sections.read')
  listInstructorAttendance(
    @Param('sectionId', new ParseUUIDPipe({ version: '4' })) sectionId: string,
    @CurrentUser() user: UserEntity,
  ) {
    return this.workflows.listInstructorAttendance(sectionId, user);
  }

  @Post('academic/appeals')
  @Roles('student')
  createAppeal(@Body() dto: CreateAppealDto, @CurrentUser() user: UserEntity) {
    return this.workflows.createAppeal(dto.academicRecordId, dto.reason, user);
  }

  @Get('academic/appeals/me')
  @Roles('student')
  listStudentAppeals(@CurrentUser() user: UserEntity) {
    return this.workflows.listStudentAppeals(user);
  }

  @Get('academic/appeals')
  @Roles('department_head', 'system_admin')
  @Permissions('academic.grades.manage')
  listAppealsForReview(@CurrentUser() user: UserEntity) {
    return this.workflows.listAppealsForReview(user);
  }

  @Post('academic/appeals/:appealId/review')
  @Roles('department_head', 'system_admin')
  @Permissions('academic.grades.manage')
  reviewAppeal(
    @Param('appealId', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() dto: ReviewAppealDto,
    @CurrentUser() user: UserEntity,
  ) {
    return this.workflows.reviewAppeal(id, dto.status, dto.decisionNotes, user);
  }

  @Post('academic/violations')
  @Roles('instructor', 'department_head', 'system_admin')
  @Permissions('academic.assessments.manage')
  reportViolation(@Body() dto: CreateViolationDto, @CurrentUser() user: UserEntity) {
    return this.workflows.reportViolation(dto, user);
  }

  @Get('academic/violations')
  @Roles('department_head', 'system_admin')
  @Permissions('academic.assessments.manage')
  @Header('Cache-Control', 'no-store')
  listViolationsForReview(@CurrentUser() user: UserEntity) {
    return this.workflows.listViolationsForReview(user);
  }

  @Post('academic/violations/:violationId/review')
  @Roles('department_head', 'system_admin')
  @Permissions('academic.assessments.manage')
  reviewViolation(
    @Param('violationId', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() dto: ReviewViolationDto,
    @CurrentUser() user: UserEntity,
  ) {
    return this.workflows.reviewViolation(id, dto.status, dto.decisionNotes, user);
  }
}
