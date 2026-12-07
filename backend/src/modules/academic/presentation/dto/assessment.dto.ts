import { Type } from 'class-transformer';
import {
  IsArray,
  IsEnum,
  IsBoolean,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  Min,
  MaxLength,
  ValidateNested,
} from 'class-validator';

export class SaveAnswerDto {
  @IsUUID('4') questionId!: string;
  @IsObject() answerPayload!: Record<string, unknown>;
}

export class SubmitAttemptDto {
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => SaveAnswerDto)
  answers?: SaveAnswerDto[];

  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}

export class ProctorEventDto {
  @IsString()
  @MaxLength(64)
  eventType!: string;

  @IsEnum(['info', 'warning', 'critical'])
  severity!: 'info' | 'warning' | 'critical';

  @IsOptional()
  @IsObject()
  details?: Record<string, unknown>;
}

export class CreateExaminationDto {
  @IsUUID('4') sectionId!: string;
  @IsString() @MaxLength(255) titleAr!: string;
  @IsString() @MaxLength(255) titleEn!: string;
  @IsEnum(['quiz', 'midterm', 'final']) type!: 'quiz' | 'midterm' | 'final';
  @IsInt() @Min(1) @Max(1440) durationMinutes!: number;
  @IsInt() @Min(1) @Max(10) maxAttempts!: number;
  @IsInt() @Min(1) @Max(1000) totalMarks!: number;
  @IsString() startsAt!: string;
  @IsString() endsAt!: string;
  @IsOptional() @IsBoolean() requiresProctoring?: boolean;
  @IsOptional() @IsObject() instructions?: Record<string, string[]>;
}

export class CreateQuestionDto {
  @IsEnum(['multiple_choice', 'true_false', 'short_answer']) questionType!: 'multiple_choice' | 'true_false' | 'short_answer';
  @IsString() @MaxLength(5000) textAr!: string;
  @IsString() @MaxLength(5000) textEn!: string;
  @IsOptional() @IsArray() optionsAr?: string[];
  @IsOptional() @IsArray() optionsEn?: string[];
  @IsOptional() @IsObject() correctAnswer?: Record<string, unknown>;
  @IsInt() @Min(0) @Max(1000) points!: number;
  @IsInt() @Min(1) @Max(1000) displayOrder!: number;
}

export class ManualGradeDto {
  @IsInt() @Min(0) @Max(1000) awardedPoints!: number;
  @IsOptional() @IsString() @MaxLength(5000) graderNotes?: string;
}

export class ProctorReviewDto {
  @IsEnum(['reviewed', 'dismissed']) reviewStatus!: 'reviewed' | 'dismissed';
  @IsOptional() @IsString() @MaxLength(5000) reviewNotes?: string;
}

export class CreateQuestionBankDto {
  @IsUUID('4') sectionId!: string;
  @IsString() @MaxLength(255) titleAr!: string;
  @IsString() @MaxLength(255) titleEn!: string;
}

export class StartExaminationDto {
  @IsBoolean() consentAccepted!: boolean;
  @IsString() @MaxLength(64) consentVersion!: string;
  @IsOptional() @IsObject() readiness?: Record<string, unknown>;
}

export class IdentityReviewDto {
  @IsEnum(['verified', 'rejected']) status!: 'verified' | 'rejected';
  @IsOptional() @IsString() @MaxLength(5000) reviewNotes?: string;
}
