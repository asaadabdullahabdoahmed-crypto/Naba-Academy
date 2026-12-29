import { Header, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { LearningMediaUploadDto } from '../dto/learning-media.dto';
import {
  LEARNING_MEDIA_MAX_BYTES,
  LearningMediaFile,
} from '../../application/learning-media.util';
import { RequireGlobalAdmin } from '../../../identity/presentation/decorators/global-admin.decorator';
import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Put, UseGuards } from '@nestjs/common';
import { RemainingAcademicService } from '../../application/remaining-academic.service';
import { SessionAuthGuard } from '../../../identity/presentation/guards/session-auth.guard';
import { RolesGuard } from '../../../identity/presentation/guards/roles.guard';
import { Roles } from '../../../identity/presentation/decorators/roles.decorator';
import { Permissions } from '../../../identity/presentation/decorators/permissions.decorator';
import { CurrentUser } from '../../../identity/presentation/decorators/current-user.decorator';
import { UserEntity } from '../../../identity/infrastructure/persistence/entities/user.entity';
import {
  CreateLearningModuleDto, CreateLearningLessonDto, ProgressDto, GraduationProjectDto,
  ProjectReviewDto, MilestoneDto, FieldTrainingDto, FieldTrainingUpdateDto,
  HelpdeskTicketDto, HelpdeskUpdateDto, HelpdeskCommentDto, NotificationDto,
  CalendarEventDto, AlumniProfileDto, AcademicPolicyDto,
  PrerequisiteDto, GradeRecordDto,
  AnnouncementDto,
} from '../dto/remaining-academic.dto';

@Controller()
@UseGuards(SessionAuthGuard, RolesGuard)
export class RemainingAcademicController {
  constructor(private readonly academic: RemainingAcademicService) {}


  @Post('academic/learning/modules/:moduleId/media-lessons')
  @Roles('instructor')
  @Permissions('academic.sections.manage')
  @Header('Cache-Control', 'no-store')
  @UseInterceptors(FileInterceptor('file', {
    limits: {
      fileSize: LEARNING_MEDIA_MAX_BYTES,
      files: 1,
      fields: 3,
      parts: 4,
      fieldSize: 2048,
    },
  }))
  uploadLessonMedia(
    @Param('moduleId', new ParseUUIDPipe({ version: '4' })) moduleId: string,
    @Body() input: LearningMediaUploadDto,
    @UploadedFile() file: LearningMediaFile | undefined,
    @CurrentUser() user: UserEntity,
  ) {
    return this.academic.createMediaLesson(moduleId, input, file, user);
  }

  @Get('academic/learning/lessons/:lessonId/media')
  @Roles('student')
  @Header('Cache-Control', 'no-store')
  studentLessonMedia(
    @Param('lessonId', new ParseUUIDPipe({ version: '4' })) lessonId: string,
    @CurrentUser() user: UserEntity,
  ) {
    return this.academic.getStudentLessonMedia(lessonId, user);
  }

  @Post('academic/learning/modules') @Roles('instructor') @Permissions('academic.sections.manage')
  createModule(@Body() dto: CreateLearningModuleDto, @CurrentUser() user: UserEntity) { return this.academic.createModule(dto.sectionId,dto.titleAr,dto.titleEn,dto.displayOrder,user); }
  @Get('academic/learning/sections/:sectionId/manage/modules') @Roles('instructor') @Permissions('academic.sections.read')
  listInstructorModules(@Param('sectionId',new ParseUUIDPipe({version:'4'})) sectionId:string,@CurrentUser() user:UserEntity) { return this.academic.listInstructorModules(sectionId,user); }
  @Post('academic/learning/modules/:moduleId/publish') @Roles('instructor') @Permissions('academic.sections.manage')
  publishModule(@Param('moduleId',new ParseUUIDPipe({version:'4'})) id:string,@CurrentUser() user:UserEntity) { return this.academic.publishModule(id,user); }
  @Post('academic/learning/modules/:moduleId/lessons') @Roles('instructor') @Permissions('academic.sections.manage')
  createLesson(@Param('moduleId',new ParseUUIDPipe({version:'4'})) id:string,@Body() dto:CreateLearningLessonDto,@CurrentUser() user:UserEntity) { return this.academic.createLesson(id,dto,user); }
  @Get('academic/learning/modules/:moduleId/manage/lessons') @Roles('instructor') @Permissions('academic.sections.read')
  listInstructorLessons(@Param('moduleId',new ParseUUIDPipe({version:'4'})) id:string,@CurrentUser() user:UserEntity) { return this.academic.listInstructorLessons(id,user); }
  @Get('academic/learning/sections/:sectionId/modules') @Roles('student')
  listModules(@Param('sectionId',new ParseUUIDPipe({version:'4'})) sectionId:string,@CurrentUser() user:UserEntity) { return this.academic.listPublishedModules(sectionId,user); }
  @Get('academic/learning/modules/:moduleId/lessons') @Roles('student')
  listLessons(@Param('moduleId',new ParseUUIDPipe({version:'4'})) id:string,@CurrentUser() user:UserEntity) { return this.academic.listLessons(id,user); }
  @Post('academic/learning/lessons/:lessonId/publish') @Roles('instructor') @Permissions('academic.sections.manage')
  publishLesson(@Param('lessonId',new ParseUUIDPipe({version:'4'})) id:string,@CurrentUser() user:UserEntity) { return this.academic.publishLesson(id,user); }
  @Post('academic/learning/lessons/:lessonId/progress') @Roles('student')
  updateProgress(@Param('lessonId',new ParseUUIDPipe({version:'4'})) id:string,@Body() dto:ProgressDto,@CurrentUser() user:UserEntity) { return this.academic.updateProgress(id,dto.progressPercent,user); }

  @Post('academic/graduation-projects') @Roles('student')
  createProject(@Body() dto:GraduationProjectDto,@CurrentUser() user:UserEntity) { return this.academic.createProject(dto.titleAr,dto.titleEn,dto.proposal,user); }
  @Post('academic/graduation-projects/:projectId/submit') @Roles('student')
  submitProject(@Param('projectId',new ParseUUIDPipe({version:'4'})) id:string,@CurrentUser() user:UserEntity) { return this.academic.submitProject(id,user); }
  @Post('academic/graduation-projects/:projectId/review') @Roles('instructor','department_head') @Permissions('academic.graduation.manage')
  reviewProject(@Param('projectId',new ParseUUIDPipe({version:'4'})) id:string,@Body() dto:ProjectReviewDto,@CurrentUser() user:UserEntity) { return this.academic.reviewProject(id,dto.status,dto.notes,user); }
  @Post('academic/graduation-projects/:projectId/milestones') @Roles('instructor') @Permissions('academic.graduation.manage')
  createMilestone(@Param('projectId',new ParseUUIDPipe({version:'4'})) id:string,@Body() dto:MilestoneDto,@CurrentUser() user:UserEntity) { return this.academic.createMilestone(id,dto.title,dto.description,dto.dueAt,user); }

  @Post('academic/field-training') @Roles('department_head','instructor') @Permissions('academic.graduation.manage')
  createTraining(@Body() dto:FieldTrainingDto,@CurrentUser() user:UserEntity) { return this.academic.createTraining(dto.studentUserId,dto.siteName,dto.supervisorName,dto.startsAt,dto.endsAt,dto.requiredHours,user); }
  @Put('academic/field-training/:trainingId') @Roles('department_head','instructor') @Permissions('academic.graduation.manage')
  updateTraining(@Param('trainingId',new ParseUUIDPipe({version:'4'})) id:string,@Body() dto:FieldTrainingUpdateDto,@CurrentUser() user:UserEntity) { return this.academic.updateTraining(id,dto.completedHours,dto.status,dto.evaluation,user); }

  @Post('support/tickets') @Roles('student','instructor','department_head','system_admin')
  createTicket(@Body() dto:HelpdeskTicketDto,@CurrentUser() user:UserEntity) { return this.academic.createTicket(dto.category,dto.subject,dto.description,dto.priority,user); }
  @Get('support/tickets/me') @Roles('student','instructor','department_head','system_admin')
  ticketInbox(@CurrentUser() user:UserEntity) { return this.academic.ticketInbox(user); }
  @Get('support/tickets') @Roles('department_head') @Permissions('academic.support.manage')
  listTickets(@CurrentUser() user:UserEntity) { return this.academic.listTickets(user); }
  @Get('admin/support/tickets') @Roles('system_admin')
  @RequireGlobalAdmin() @Permissions('academic.support.manage')
  listAdminTickets(@CurrentUser() user:UserEntity) { return this.academic.listTicketsForAdministration(user); }
  @Put('admin/support/tickets/:ticketId') @Roles('system_admin')
  @RequireGlobalAdmin() @Permissions('academic.support.manage')
  updateAdminTicket(@Param('ticketId',new ParseUUIDPipe({version:'4'})) id:string,@Body() dto:HelpdeskUpdateDto,@CurrentUser() user:UserEntity) {
    return this.academic.updateTicketForAdministration(id,dto.status,dto.priority,dto.assignedToUserId,dto.resolution,user);
  }
  @Put('support/tickets/:ticketId') @Roles('department_head') @Permissions('academic.support.manage')
  updateTicket(@Param('ticketId',new ParseUUIDPipe({version:'4'})) id:string,@Body() dto:HelpdeskUpdateDto,@CurrentUser() user:UserEntity) { return this.academic.updateTicket(id,dto.status,dto.priority,dto.assignedToUserId,dto.resolution,user); }
  @Post('support/tickets/:ticketId/comments') @Roles('student','instructor','department_head','system_admin')
  addComment(@Param('ticketId',new ParseUUIDPipe({version:'4'})) id:string,@Body() dto:HelpdeskCommentDto,@CurrentUser() user:UserEntity) { return this.academic.addTicketComment(id,dto.body,dto.isInternal,user); }

  @Post('academic/notifications') @Roles('department_head') @Permissions('academic.support.manage')
  enqueueNotification(@Body() dto:NotificationDto,@CurrentUser() user:UserEntity) { return this.academic.enqueueNotification(dto.recipientUserId,dto.type,dto.title,dto.body,dto.payload,user); }
  @Get('academic/notifications/me') @Roles('student','instructor','department_head','system_admin')
  notifications(@CurrentUser() user:UserEntity) { return this.academic.notificationsForUser(user); }
  @Post('academic/notifications/:notificationId/read') @Roles('student','instructor','department_head','system_admin')
  readNotification(@Param('notificationId',new ParseUUIDPipe({version:'4'})) id:string,@CurrentUser() user:UserEntity) { return this.academic.markNotificationRead(id,user); }
  @Post('academic/notifications/dispatch') @Roles('system_admin')
  @RequireGlobalAdmin() @Permissions('academic.support.manage')
  dispatchNotifications(@CurrentUser() _user:UserEntity) { return this.academic.dispatchPendingNotifications(); }
  @Post('academic/calendar/events') @Roles('instructor','department_head') @Permissions('academic.sections.manage')
  createCalendarEvent(@Body() dto:CalendarEventDto,@CurrentUser() user:UserEntity) { return this.academic.createCalendarEvent(dto.title,dto.description,dto.startsAt,dto.endsAt,dto.scopeType,dto.scopeId,user); }

  @Post('academic/announcements') @Roles('instructor') @Permissions('academic.sections.manage')
  broadcastAnnouncement(@Body() dto:AnnouncementDto,@CurrentUser() user:UserEntity) { return this.academic.broadcastAnnouncement(dto.sectionId,dto.title,dto.body,user); }
  @Get('academic/calendar/feed') @Roles('student','instructor','department_head','system_admin')
  calendarFeed(@CurrentUser() user:UserEntity) { return this.academic.calendarFeed(user); }

  @Post('academic/alumni/profile') @Roles('student','system_admin')
  updateAlumni(@Body() dto:AlumniProfileDto,@CurrentUser() user:UserEntity) { return this.academic.updateAlumniProfile(dto.directoryVisible,dto.employmentStatus||null,dto.employer||null,dto.jobTitle||null,dto.linkedinUrl||null,user); }
  @Get('academic/alumni/profile') @Roles('student','system_admin')
  alumniProfile(@CurrentUser() user:UserEntity) { return this.academic.getAlumniProfile(user); }
  @Get('academic/alumni/directory') @Roles('student','instructor','department_head','system_admin')
  alumniDirectory(@CurrentUser() user:UserEntity) { return this.academic.directory(user); }

  @Post('academic/policies') @Roles('system_admin')
  @RequireGlobalAdmin() @Permissions('academic.structure.manage')
  setPolicy(@Body() dto:AcademicPolicyDto,@CurrentUser() user:UserEntity) { return this.academic.setPolicy(dto.policyType,dto.key,dto.value,dto.effectiveFrom,dto.effectiveTo,user); }
  @Post('academic/prerequisites') @Roles('department_head','system_admin') @Permissions('academic.structure.manage')
  addPrerequisite(@Body() dto:PrerequisiteDto,@CurrentUser() user:UserEntity) { return this.academic.addPrerequisite({courseId:dto.courseId,prerequisiteCourseId:dto.prerequisiteCourseId,ruleGroup:dto.ruleGroup,minimumOutcome:dto.minimumOutcome,effectiveFrom:dto.effectiveFrom},user); }
  @Post('academic/grades') @Roles('instructor','department_head','system_admin') @Permissions('academic.grades.manage')
  createGradeRecord(@Body() dto:GradeRecordDto,@CurrentUser() user:UserEntity) { return this.academic.createGradeRecord(dto,user); }
  @Get('students/me/gpa') @Roles('student')
  getGpa(@CurrentUser() user:UserEntity) { return this.academic.calculateGpa(user.id,user); }
}
