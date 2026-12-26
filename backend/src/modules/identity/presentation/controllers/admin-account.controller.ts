import { CsrfGuard } from '../guards/csrf.guard';
import { Body, Controller, Post, UseGuards } from '@nestjs/common';
import { IsEmail, IsIn, IsOptional, IsString, MaxLength, MinLength, Matches } from 'class-validator';
import { RegistrationService } from '../../application/services/registration.service';
import { UserEntity } from '../../infrastructure/persistence/entities/user.entity';
import { CurrentUser } from '../decorators/current-user.decorator';
import { Roles } from '../decorators/roles.decorator';
import { Permissions } from '../decorators/permissions.decorator';
import { RequireGlobalAdmin } from '../decorators/global-admin.decorator';
import { SessionAuthGuard } from '../guards/session-auth.guard';
import { RolesGuard } from '../guards/roles.guard';
export class CreateAdministrativeAccountDto {
  @IsEmail() @MaxLength(254) email!: string;
  @IsString() @Matches(/\S/) @MaxLength(255) fullNameAr!: string;
  @IsString() @Matches(/\S/) @MaxLength(255) fullNameEn!: string;
  @IsOptional() @IsString() @MinLength(10) @MaxLength(20) nationalId?: string;
  @IsOptional() @IsString() @MaxLength(30) phone?: string;
  @IsIn(['direct', 'invite']) mode!: 'direct' | 'invite';
  @IsOptional() @IsString() @MaxLength(128) password?: string;
}
@Controller('admin/users')
@UseGuards(SessionAuthGuard, CsrfGuard, RolesGuard)
export class AdminAccountController {
  constructor(private readonly registration: RegistrationService) {}
  @Post()
  @Roles('system_admin')
  @RequireGlobalAdmin()
  @Permissions('academic.users.manage')
  create(@Body() dto: CreateAdministrativeAccountDto, @CurrentUser() actor: UserEntity) {
    return this.registration.createAdministrativeAccount(dto, actor);
  }
}
