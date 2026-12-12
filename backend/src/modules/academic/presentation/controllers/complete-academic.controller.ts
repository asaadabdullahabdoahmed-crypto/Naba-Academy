import { Body, Controller, Get, Param, ParseUUIDPipe, Post, UseGuards } from '@nestjs/common';
import { CompleteAcademicService } from '../../application/complete-academic.service';
import { SessionAuthGuard } from '../../../identity/presentation/guards/session-auth.guard';
import { RolesGuard } from '../../../identity/presentation/guards/roles.guard';
import { Roles } from '../../../identity/presentation/decorators/roles.decorator';
import { CurrentUser } from '../../../identity/presentation/decorators/current-user.decorator';
import { UserEntity } from '../../../identity/infrastructure/persistence/entities/user.entity';
import {
  SubmitAdmissionDto, DecideAdmissionDto, PostFinanceDto, RequestDocumentDto,
  SendMessageDto, OpenSurveyDto, SurveyResponseDto, SubmitClearanceDto,
} from '../dto/complete-academic.dto';

@Controller()
@UseGuards(SessionAuthGuard, RolesGuard)
export class CompleteAcademicController {
  constructor(private readonly academic: CompleteAcademicService) {}

  @Post('academic/admissions')
  @Roles('student','system_admin')
  submitAdmission(@Body() dto: SubmitAdmissionDto, @CurrentUser() user: UserEntity) {
    return this.academic.submitAdmission(dto.email, dto.nationalId || null, dto.programId || null, user);
  }

  @Post('academic/admissions/:applicationId/decision')
  @Roles('system_admin','department_head')
  decideAdmission(@Param('applicationId', new ParseUUIDPipe({ version: '4' })) id: string, @Body() dto: DecideAdmissionDto, @CurrentUser() user: UserEntity) {
    return this.academic.decideAdmission(id, dto.status, dto.notes, user);
  }

  @Post('academic/finance/entries')
  @Roles('system_admin')
  postFinance(@Body() dto: PostFinanceDto, @CurrentUser() user: UserEntity) {
    return this.academic.postFinanceEntry(dto.studentUserId, dto.entryType, dto.amountMinor, dto.currency, dto.description, dto.reference, user);
  }

  @Get('students/me/finance-balance')
  @Roles('student')
  getFinanceBalance(@CurrentUser() user: UserEntity) {
    return this.academic.getFinanceBalance(user.id, user);
  }

  @Post('academic/documents/request')
  @Roles('student')
  requestDocument(@Body() dto: RequestDocumentDto, @CurrentUser() user: UserEntity) {
    return this.academic.requestDocument(dto.documentType, user);
  }

  @Get('academic/documents/verify/:code')
  @Roles('student','instructor','department_head','system_admin')
  verifyDocument(@Param('code') code: string) {
    return this.academic.verifyDocument(code);
  }

  @Post('academic/messages')
  @Roles('student','instructor','department_head','system_admin')
  sendMessage(@Body() dto: SendMessageDto, @CurrentUser() user: UserEntity) {
    return this.academic.sendMessage(dto.recipientUserId, dto.subject, dto.body, user);
  }

  @Get('academic/messages/inbox')
  @Roles('student','instructor','department_head','system_admin')
  inbox(@CurrentUser() user: UserEntity) {
    return this.academic.inbox(user);
  }

  @Post('academic/surveys')
  @Roles('department_head','system_admin')
  openSurvey(@Body() dto: OpenSurveyDto, @CurrentUser() user: UserEntity) {
    return this.academic.openSurvey(dto.titleAr, dto.titleEn, dto.surveyType, dto.closesAt, user);
  }

  @Post('academic/surveys/:surveyId/responses')
  @Roles('student','instructor')
  respondSurvey(@Param('surveyId', new ParseUUIDPipe({ version: '4' })) id: string, @Body() dto: SurveyResponseDto, @CurrentUser() user: UserEntity) {
    return this.academic.respondSurvey(id, dto.answers, user);
  }

  @Post('academic/library/:resourceId/reserve')
  @Roles('student')
  reserveResource(@Param('resourceId', new ParseUUIDPipe({ version: '4' })) id: string, @CurrentUser() user: UserEntity) {
    return this.academic.reserveResource(id, user);
  }

  @Post('students/me/graduation-clearance')
  @Roles('student')
  submitClearance(@Body() dto: SubmitClearanceDto, @CurrentUser() user: UserEntity) {
    return this.academic.submitClearance(dto.requirements, user);
  }

  @Get('academic/reports/summary')
  @Roles('department_head','system_admin')
  reportSummary() {
    return this.academic.reportSummary();
  }

  @Get('admin/users')
  @Roles('system_admin')
  listUsers() {
    return this.academic.listUsersForAdministration();
  }

  @Get('admin/audit')
  @Roles('system_admin')
  listAuditEvents() {
    return this.academic.listAuditEvents();
  }
}
