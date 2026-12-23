import { Body, Controller, Get, Header, Param, ParseEnumPipe, ParseUUIDPipe, Post, UseGuards, UsePipes, ValidationPipe } from '@nestjs/common';
import { Roles } from '../../../identity/presentation/decorators/roles.decorator';
import { Permissions } from '../../../identity/presentation/decorators/permissions.decorator';
import { RequireGlobalAdmin } from '../../../identity/presentation/decorators/global-admin.decorator';
import { CurrentUser } from '../../../identity/presentation/decorators/current-user.decorator';
import { SessionAuthGuard } from '../../../identity/presentation/guards/session-auth.guard';
import { RolesGuard } from '../../../identity/presentation/guards/roles.guard';
import { UserEntity } from '../../../identity/infrastructure/persistence/entities/user.entity';
import { AcademicStructureWriteService } from '../../application/academic-structure-write.service';
import { AssignStudentPlacementDto, CreateAcademicTermDto, CreateCourseOfferingDto, CreateStructureDto, RenameStructureDto, StructureKind } from '../dto/academic-structure-write.dto';

@Controller('admin/academic-structure')
@UseGuards(SessionAuthGuard, RolesGuard)
@UsePipes(new ValidationPipe({ transform: true, whitelist: true, forbidNonWhitelisted: true }))
export class AcademicStructureWriteController {
  constructor(private readonly structure: AcademicStructureWriteService) {}

  @Get('students/:userId/placement')
  @Roles('system_admin')
  @RequireGlobalAdmin()
  @Permissions('academic.structure.manage', 'academic.users.manage')
  @Header('Cache-Control', 'no-store')
  getStudentPlacement(@Param('userId', new ParseUUIDPipe({ version: '4' })) userId: string) {
    return this.structure.getStudentPlacement(userId);
  }

  @Post('students/:userId/placement')
  @Roles('system_admin')
  @RequireGlobalAdmin()
  @Permissions('academic.structure.manage', 'academic.users.manage')
  assignStudentPlacement(
    @Param('userId', new ParseUUIDPipe({ version: '4' })) userId: string,
    @Body() input: AssignStudentPlacementDto,
    @CurrentUser() user: UserEntity,
  ) {
    return this.structure.assignStudentPlacement(userId, input.programId, user.id);
  }

  @Post(':kind')
  @Roles('system_admin')
  @RequireGlobalAdmin()
  @Permissions('academic.structure.manage')
  create(
    @Param('kind', new ParseEnumPipe(StructureKind)) kind: StructureKind,
    @Body() input: CreateStructureDto,
    @CurrentUser() user: UserEntity,
  ) {
    return this.structure.create(kind, input, user.id);
  }

  @Post(':kind/:id/rename')
  @Roles('system_admin')
  @RequireGlobalAdmin()
  @Permissions('academic.structure.manage')
  rename(
    @Param('kind', new ParseEnumPipe(StructureKind)) kind: StructureKind,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() input: RenameStructureDto,
    @CurrentUser() user: UserEntity,
  ) {
    return this.structure.rename(kind, id, input, user.id);
  }
  @Post('terms/create')
  @Roles('system_admin')
  @RequireGlobalAdmin()
  @Permissions('academic.structure.manage')
  createTerm(@Body() input: CreateAcademicTermDto, @CurrentUser() user: UserEntity) {
    return this.structure.createTerm(input, user.id);
  }

  @Post('terms/:id/activate')
  @Roles('system_admin')
  @RequireGlobalAdmin()
  @Permissions('academic.structure.manage')
  activateTerm(@Param('id', new ParseUUIDPipe({ version: '4' })) id: string, @CurrentUser() user: UserEntity) {
    return this.structure.activateTerm(id, user.id);
  }

  @Post('courses/:courseId/offerings')
  @Roles('system_admin')
  @RequireGlobalAdmin()
  @Permissions('academic.structure.manage')
  createOffering(@Param('courseId', new ParseUUIDPipe({ version: '4' })) courseId: string,
    @Body() input: CreateCourseOfferingDto, @CurrentUser() user: UserEntity) {
    return this.structure.createOffering(courseId, input, user.id);
  }

  @Post('offerings/:id/open')
  @Roles('system_admin')
  @RequireGlobalAdmin()
  @Permissions('academic.structure.manage')
  openOffering(@Param('id', new ParseUUIDPipe({ version: '4' })) id: string, @CurrentUser() user: UserEntity) {
    return this.structure.openOffering(id, user.id);
  }

}
