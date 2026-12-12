import { IsBoolean, IsEnum, IsInt, IsOptional, IsString, IsUUID, Max, MaxLength, Min } from 'class-validator';

export class CreateAssignmentDto {
  @IsUUID('4') sectionId!: string;
  @IsString() @MaxLength(255) titleAr!: string;
  @IsString() @MaxLength(255) titleEn!: string;
  @IsString() @MaxLength(5000) briefAr!: string;
  @IsString() @MaxLength(5000) briefEn!: string;
  @IsString() dueAt!: string;
  @IsInt() @Min(0) @Max(1000) maxPoints!: number;
  @IsOptional() @IsBoolean() allowLate?: boolean;
}

export class SubmitAssignmentDto {
  @IsString() @MaxLength(500) privateObjectKey!: string;
}

export class CreateAssignmentUploadDto {
  @IsString() @MaxLength(255) fileName!: string;
  @IsString() @MaxLength(128) contentType!: string;
}

export class GradeAssignmentDto {
  @IsInt() @Min(0) @Max(1000) awardedPoints!: number;
  @IsOptional() @IsString() @MaxLength(5000) feedback?: string;
}

export class CreateAttendanceSessionDto {
  @IsUUID('4') sectionId!: string;
  @IsString() startsAt!: string;
}

export class RecordAttendanceDto {
  @IsUUID('4') studentUserId!: string;
  @IsEnum(['present','late','absent','excused']) status!: 'present'|'late'|'absent'|'excused';
  @IsOptional() @IsString() @MaxLength(5000) notes?: string;
}

export class CreateAppealDto {
  @IsUUID('4') academicRecordId!: string;
  @IsString() @MaxLength(5000) reason!: string;
}

export class ReviewAppealDto {
  @IsEnum(['accepted','rejected','resolved']) status!: 'accepted'|'rejected'|'resolved';
  @IsOptional() @IsString() @MaxLength(5000) decisionNotes?: string;
}

export class CreateViolationDto {
  @IsUUID('4') studentUserId!: string;
  @IsOptional() @IsUUID('4') sectionId?: string;
  @IsOptional() @IsUUID('4') attemptId?: string;
  @IsString() @MaxLength(64) violationType!: string;
  @IsString() @MaxLength(5000) description!: string;
}

export class ReviewViolationDto {
  @IsEnum(['under_review','confirmed','dismissed','resolved']) status!: 'under_review'|'confirmed'|'dismissed'|'resolved';
  @IsOptional() @IsString() @MaxLength(5000) decisionNotes?: string;
}
