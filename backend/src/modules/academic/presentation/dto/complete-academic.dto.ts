import { Transform } from 'class-transformer';
import { IsArray, IsEmail, IsEnum, IsIn, IsInt, IsObject, IsOptional, IsString, IsUUID, Max, MaxLength, Min } from 'class-validator';

export class SubmitAdmissionDto {
  @IsEmail() email!: string;
  @IsOptional() @IsString() @MaxLength(20) nationalId?: string;
  @IsOptional() @IsUUID('4') programId?: string;
}

export class DecideAdmissionDto {
  @IsEnum(['accepted','rejected','waitlisted']) status!: 'accepted'|'rejected'|'waitlisted';
  @IsOptional() @IsString() @MaxLength(5000) notes?: string;
}

export class PostFinanceDto {
  @IsUUID('4') studentUserId!: string;
  @IsEnum(['charge','payment','adjustment','waiver']) entryType!: 'charge'|'payment'|'adjustment'|'waiver';
  @IsInt() amountMinor!: number;
  @IsString() @MaxLength(3) currency!: string;
  @IsString() @MaxLength(500) description!: string;
  @IsOptional() @IsString() @MaxLength(128) reference?: string;
}

export class RequestDocumentDto {
  @IsEnum(['transcript','enrollment_letter','certificate','document']) documentType!: 'transcript'|'enrollment_letter'|'certificate'|'document';
}

export class SendMessageDto {
  @IsUUID('4') recipientUserId!: string;
  @IsString() @MaxLength(255) subject!: string;
  @IsString() @MaxLength(5000) body!: string;
}

export class OpenSurveyDto {
  @IsString() @MaxLength(255) titleAr!: string;
  @IsString() @MaxLength(255) titleEn!: string;
  @IsString() @MaxLength(32) surveyType!: string;
  @IsOptional() @IsString() closesAt?: string;
}

export class SurveyResponseDto {
  @IsObject() answers!: Record<string, unknown>;
}

export class SubmitClearanceDto {
  @IsObject() requirements!: Record<string, unknown>;
}

export class LibraryResourceQueryDto {
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MaxLength(100)
  search?: string;
}

export class CreateLibraryResourceDto {
  @IsString() @MaxLength(255) titleAr!: string;
  @IsString() @MaxLength(255) titleEn!: string;
  @IsString() @MaxLength(32) resourceType!: string;
  @IsOptional() @IsString() @MaxLength(32) isbn?: string;
}

export class UpdateUserAccountStatusDto {
  @IsEnum(['active', 'disabled']) status!: 'active' | 'disabled';
}

export class UserRoleAssignmentDto {
  @IsEnum(['system_admin', 'department_head', 'instructor', 'student'])
  roleCode!: 'system_admin' | 'department_head' | 'instructor' | 'student';

  @IsEnum(['global', 'department', 'program', 'course_offering'])
  scopeType!: 'global' | 'department' | 'program' | 'course_offering';

  @IsOptional()
  @IsUUID('4')
  scopeId?: string | null;
}

/** Directory search is bounded and never exposes identities to non-global administrators. */
export class AdminUsersQueryDto {
  @IsOptional()
  @Transform(({ value }) => typeof value === 'string' ? value.trim() : value)
  @IsString()
  @MaxLength(254)
  search?: string;

  @IsOptional()
  @IsIn(['system_admin', 'college_dean', 'department_head', 'instructor', 'student'])
  role?: 'system_admin' | 'college_dean' | 'department_head' | 'instructor' | 'student';
}

/** A fixed reviewed policy; callers cannot supply arbitrary grants. */
export class EnableInstructorTeachingDto {
  @IsIn(['instructor-teaching-v1']) policyVersion!: string;
}
