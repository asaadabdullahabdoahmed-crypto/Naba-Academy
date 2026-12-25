import { CreateCourseOfferingDto } from '../dto/academic-structure-write.dto';
import {
  AcademicStructureWriteService
} from '../../application/academic-structure-write.service';

import {
  AssignStudentPlacementDto,
  CreateStructureDto,
  RenameStructureDto,
  StructureKind
} from '../dto/academic-structure-write.dto';

import { Body, ForbiddenException, ConflictException, Controller, Get, NotFoundException, Param, ParseUUIDPipe, Post, Query, UseGuards, ValidationPipe } from '@nestjs/common';
import { IsUUID } from 'class-validator';
import { AcademicOperationsService } from '../../application/academic-operations.service';
import { AcademicCatalogQueryDto } from '../dto/academic-catalog-query.dto';
import {
  EnsureDefaultSectionDto,
  AssignTeacherDto,
  AdminEnrollStudentDto,
} from '../dto/academic-operations.dto';
import { DataSource } from 'typeorm';
import { Roles } from '../../../identity/presentation/decorators/roles.decorator';
import { Permissions } from '../../../identity/presentation/decorators/permissions.decorator';
import { RequireGlobalAdmin } from '../../../identity/presentation/decorators/global-admin.decorator';
import { CurrentUser } from '../../../identity/presentation/decorators/current-user.decorator';
import { SessionAuthGuard } from '../../../identity/presentation/guards/session-auth.guard';
import { RolesGuard } from '../../../identity/presentation/guards/roles.guard';
import { UserEntity } from '../../../identity/infrastructure/persistence/entities/user.entity';
class AppointmentDto {
  @IsUUID('4') userId!: string;
}
@Controller('admin/college-deans')
@UseGuards(SessionAuthGuard, RolesGuard)
@Roles('system_admin')
@RequireGlobalAdmin()
@Permissions('academic.structure.manage', 'academic.users.manage')
export class CollegeDeanController {
  constructor(private readonly db: DataSource) {}
  @Get('candidates')
  candidates(
    @Query('collegeId', new ParseUUIDPipe({ version: '4' }))
    collegeId: string,
  ) {
    return this.db.query(`
      SELECT
        u.id,
        u.name_ar AS "nameAr",
        u.name_en AS "nameEn",
        u.email
      FROM users u
      WHERE u.account_status = 'active'
        AND EXISTS (
          SELECT 1
          FROM colleges c
          WHERE c.id = $1
            AND c.status = 'active'
            AND c.deleted_at IS NULL
        )
        AND NOT EXISTS (
          SELECT 1
          FROM college_dean_appointments a
          WHERE a.user_id = u.id
            AND a.ended_at IS NULL
            AND a.college_id <> $1
        )
      ORDER BY u.name_ar, u.name_en, u.id
    `, [collegeId]);
  }

  @Get(':collegeId')
  async current(@Param('collegeId', new ParseUUIDPipe({version:'4'})) collegeId: string) {
    const rows = await this.db.query(`SELECT u.id,u.name_ar AS "nameAr",u.name_en AS "nameEn",u.email FROM college_dean_appointments a JOIN users u ON u.id=a.user_id WHERE a.college_id=$1 AND a.ended_at IS NULL`, [collegeId]);
    return rows[0] ?? null;
  }
  @Post(':collegeId')
  async appoint(@Param('collegeId', new ParseUUIDPipe({version:'4'})) collegeId: string, @Body(new ValidationPipe({whitelist:true,forbidNonWhitelisted:true})) input: AppointmentDto, @CurrentUser() actor: UserEntity) {
    try {
      return await this.db.transaction(async manager => {
        const college = await manager.query(`SELECT id FROM colleges WHERE id=$1 AND status='active' AND deleted_at IS NULL FOR UPDATE`, [collegeId]);
        if (!college.length) throw new NotFoundException('College unavailable');
        const users = await manager.query(`SELECT id FROM users WHERE id=$1 AND account_status='active' FOR UPDATE`, [input.userId]);
        if (!users.length) throw new NotFoundException('User unavailable');
        const existing = await manager.query(`SELECT college_id FROM college_dean_appointments WHERE user_id=$1 AND ended_at IS NULL`, [input.userId]);
        if (existing.length && existing[0].college_id !== collegeId) throw new ConflictException('User already appointed');
        const roles = await manager.query(
          `SELECT id FROM roles WHERE code='college_dean'`
        );

        if (roles.length !== 1) {
          throw new ConflictException('College dean role unavailable');
        }

        const roleId = roles[0].id;

        if (!existing.length) {
          await manager.query(`
            UPDATE college_dean_appointments
            SET ended_at=now(),
                ended_by=$2,
                end_reason='replaced'
            WHERE college_id=$1 AND ended_at IS NULL
          `, [collegeId, actor.id]);

          await manager.query(`
            INSERT INTO college_dean_appointments
              (college_id,user_id,appointed_by)
            VALUES($1,$2,$3)
          `, [collegeId,input.userId,actor.id]);
        }

        await manager.query(`
          UPDATE user_role_assignments
          SET revoked_at=now(),
              revoked_by_user_id=$4,
              revocation_reason='College dean replaced'
          WHERE role_id=$1
            AND scope_type='college'
            AND scope_id=$2
            AND user_id<>$3
            AND revoked_at IS NULL
        `, [roleId,collegeId,input.userId,actor.id]);

        await manager.query(`
          INSERT INTO user_role_assignments
            (
              user_id, role_id, scope_type,
              scope_id, assigned_by_user_id, assigned_at
            )
          SELECT $1,$2,'college',$3,$4,now()
          WHERE NOT EXISTS (
            SELECT 1 FROM user_role_assignments
            WHERE user_id=$1
              AND role_id=$2
              AND scope_type='college'
              AND scope_id=$3
              AND revoked_at IS NULL
          )
        `, [input.userId,roleId,collegeId,actor.id]);

        return { userId: input.userId };
      });
    } catch (error) {
      if ((error as {code?:string}).code === '23505') throw new ConflictException('Conflicting appointment');
      throw error;
    }
  }
}

/** Appointment is the authority; no client-supplied college can expand scope. */
@Controller('dean/college')
@UseGuards(SessionAuthGuard, RolesGuard)
@Roles('college_dean')
export class DeanScopedController {
  constructor(
    private readonly db: DataSource,
    private readonly structure: AcademicStructureWriteService,
    private readonly operations: AcademicOperationsService,
  ) {}

  @Get('departments')
  departments(@CurrentUser() actor: UserEntity) {
    return this.structure.listDeanDepartments(actor.id);
  }

  @Post('departments')
  createDepartment(
    @Body(new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
    })) input: CreateStructureDto,
    @CurrentUser() actor: UserEntity,
  ) {
    return this.structure.create(
      StructureKind.Departments,
      input,
      actor.id,
      true,
    );
  }

  @Post('departments/:id/rename')
  renameDepartment(
    @Param('id', new ParseUUIDPipe({ version: '4' }))
    id: string,
    @Body(new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
    })) input: RenameStructureDto,
    @CurrentUser() actor: UserEntity,
  ) {
    return this.structure.rename(
      StructureKind.Departments,
      id,
      input,
      actor.id,
      true,
    );
  }


  @Get('credential-levels')
  credentialLevels(@CurrentUser() actor: UserEntity) {
    return this.structure.listDeanCredentialLevels(actor.id);
  }


  @Get('programs')
  listPrograms(@CurrentUser() actor: UserEntity) {
    return this.structure.listDeanCatalog(
      actor.id, StructureKind.Programs
    );
  }

  @Post('programs')
  createPrograms(
    @Body(new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
    })) input: CreateStructureDto,
    @CurrentUser() actor: UserEntity,
  ) {
    return this.structure.create(
      StructureKind.Programs, input, actor.id, true
    );
  }

  @Post('programs/:id/rename')
  renamePrograms(
    @Param('id', new ParseUUIDPipe({ version: '4' }))
    id: string,
    @Body(new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
    })) input: RenameStructureDto,
    @CurrentUser() actor: UserEntity,
  ) {
    return this.structure.rename(
      StructureKind.Programs, id, input, actor.id, true
    );
  }


  @Get('courses')
  listCourses(@CurrentUser() actor: UserEntity) {
    return this.structure.listDeanCatalog(
      actor.id, StructureKind.Courses
    );
  }

  @Post('courses')
  createCourses(
    @Body(new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
    })) input: CreateStructureDto,
    @CurrentUser() actor: UserEntity,
  ) {
    return this.structure.create(
      StructureKind.Courses, input, actor.id, true
    );
  }

  @Post('courses/:id/rename')
  renameCourses(
    @Param('id', new ParseUUIDPipe({ version: '4' }))
    id: string,
    @Body(new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
    })) input: RenameStructureDto,
    @CurrentUser() actor: UserEntity,
  ) {
    return this.structure.rename(
      StructureKind.Courses, id, input, actor.id, true
    );
  }

  @Get('students')
  students(@CurrentUser() actor: UserEntity) {
    return this.structure.listDeanStudents(actor.id);
  }

  @Get('student-candidates')
  studentCandidates(
    @Query('programId', new ParseUUIDPipe({ version: '4' }))
    programId: string,
    @CurrentUser() actor: UserEntity,
  ) {
    return this.structure.listDeanStudentCandidates(
      actor.id, programId
    );
  }

  @Post('students/:userId/placement')
  assignStudent(
    @Param('userId', new ParseUUIDPipe({ version: '4' }))
    userId: string,
    @Body(new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
    })) input: AssignStudentPlacementDto,
    @CurrentUser() actor: UserEntity,
  ) {
    return this.structure.assignStudentPlacement(
      userId, input.programId, actor.id, true
    );
  }

  @Get('instructors')
  instructors(@CurrentUser() actor: UserEntity) {
    return this.structure.listDeanInstructors(actor.id);
  }

  @Get('offerings')
  offerings(@CurrentUser() actor: UserEntity) {
    return this.operations.listDeanOfferings(actor);
  }

  @Get('offerings/:id/eligible-teachers')
  eligibleTeachers(
    @Param('id', new ParseUUIDPipe({ version: '4' }))
    id: string,
    @Query(new ValidationPipe({
      transform: true,
      whitelist: true,
      forbidNonWhitelisted: true,
    })) query: AcademicCatalogQueryDto,
    @CurrentUser() actor: UserEntity,
  ) {
    return this.operations.listAssignmentCandidates(
      id, 'teacher', query, actor, true
    );
  }

  @Get('offerings/:id/eligible-students')
  eligibleStudents(
    @Param('id', new ParseUUIDPipe({ version: '4' }))
    id: string,
    @Query(new ValidationPipe({
      transform: true,
      whitelist: true,
      forbidNonWhitelisted: true,
    })) query: AcademicCatalogQueryDto,
    @CurrentUser() actor: UserEntity,
  ) {
    return this.operations.listAssignmentCandidates(
      id, 'student', query, actor, true
    );
  }

  @Post('offerings/:id/default-section')
  defaultSection(
    @Param('id', new ParseUUIDPipe({ version: '4' }))
    id: string,
    @Body(new ValidationPipe({
      transform: true,
      whitelist: true,
      forbidNonWhitelisted: true,
    })) input: EnsureDefaultSectionDto,
    @CurrentUser() actor: UserEntity,
  ) {
    return this.operations.ensureDefaultSection(
      id, input.capacity, actor, true
    );
  }

  @Post('sections/:id/teachers')
  assignTeacher(
    @Param('id', new ParseUUIDPipe({ version: '4' }))
    id: string,
    @Body(new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
    })) input: AssignTeacherDto,
    @CurrentUser() actor: UserEntity,
  ) {
    return this.operations.assignTeacher(
      id, input.teacherUserId, actor, true
    );
  }

  @Post('sections/:id/enrollments')
  enrollStudent(
    @Param('id', new ParseUUIDPipe({ version: '4' }))
    id: string,
    @Body(new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
    })) input: AdminEnrollStudentDto,
    @CurrentUser() actor: UserEntity,
  ) {
    return this.operations.adminEnrollStudent(
      id, input.studentUserId, actor, true
    );
  }







  @Post('sections/:id/open')
  openSection(
    @Param('id', new ParseUUIDPipe({ version: '4' }))
    id: string,
    @CurrentUser() actor: UserEntity,
  ) {
    return this.operations.setSectionStatus(
      id, 'open', actor, true
    );
  }

  @Post('sections/:id/close')
  closeSection(
    @Param('id', new ParseUUIDPipe({ version: '4' }))
    id: string,
    @CurrentUser() actor: UserEntity,
  ) {
    return this.operations.setSectionStatus(
      id, 'closed', actor, true
    );
  }

  @Get('sections/:id/teachers')
  listTeachers(
    @Param('id', new ParseUUIDPipe({ version: '4' }))
    id: string,
    @Query(new ValidationPipe({
      transform: true,
      whitelist: true,
      forbidNonWhitelisted: true,
    })) query: AcademicCatalogQueryDto,
    @CurrentUser() actor: UserEntity,
  ) {
    return this.operations.listSectionTeachers(
      id, query, actor, true
    );
  }

  @Get('sections/:id/students')
  listStudents(
    @Param('id', new ParseUUIDPipe({ version: '4' }))
    id: string,
    @Query(new ValidationPipe({
      transform: true,
      whitelist: true,
      forbidNonWhitelisted: true,
    })) query: AcademicCatalogQueryDto,
    @CurrentUser() actor: UserEntity,
  ) {
    return this.operations.listEnrolledStudents(
      id, query, actor, true
    );
  }

  @Get('offerings/:id/section')
  offeringSection(
    @Param('id', new ParseUUIDPipe({ version: '4' }))
    id: string,
    @CurrentUser() actor: UserEntity,
  ) {
    return this.operations.getDeanOfferingSection(id, actor);
  }

  @Get('terms')
  terms(@CurrentUser() actor: UserEntity) {
    return this.structure.listDeanTerms(actor.id);
  }

  @Post('courses/:id/offerings')
  createOffering(
    @Param('id', new ParseUUIDPipe({ version: '4' }))
    id: string,
    @Body(new ValidationPipe({
      transform: true,
      whitelist: true,
      forbidNonWhitelisted: true,
    })) input: CreateCourseOfferingDto,
    @CurrentUser() actor: UserEntity,
  ) {
    return this.structure.createOffering(
      id, input, actor.id, true
    );
  }

  @Post('offerings/:id/open')
  openOffering(
    @Param('id', new ParseUUIDPipe({ version: '4' }))
    id: string,
    @CurrentUser() actor: UserEntity,
  ) {
    return this.structure.openOffering(
      id, actor.id, true
    );
  }

  @Get()
  async myCollege(@CurrentUser() actor: UserEntity) {
    const rows = await this.db.query(`
      SELECT c.id, c.code,
        c.name_ar AS "nameAr",
        c.name_en AS "nameEn"
      FROM colleges c
      JOIN college_dean_appointments a
        ON a.college_id = c.id
      JOIN users u ON u.id = a.user_id
      WHERE a.user_id = $1
        AND a.ended_at IS NULL
        AND c.status = 'active'
        AND c.deleted_at IS NULL
        AND u.account_status = 'active'
    `, [actor.id]);

    return rows[0] ?? null;
  }

  @Get(':collegeId')
  async college(@Param('collegeId', new ParseUUIDPipe({version:'4'})) collegeId: string, @CurrentUser() actor: UserEntity) {
    const rows = await this.db.query(`SELECT c.id,c.code,c.name_ar AS "nameAr",c.name_en AS "nameEn"
      FROM colleges c JOIN college_dean_appointments a ON a.college_id=c.id
      JOIN users u ON u.id=a.user_id
      WHERE c.id=$1 AND a.user_id=$2 AND a.ended_at IS NULL
      AND c.status='active' AND c.deleted_at IS NULL AND u.account_status='active'`, [collegeId,actor.id]);
    if (!rows.length) throw new ForbiddenException('College scope denied');
    return rows[0];
  }
}
