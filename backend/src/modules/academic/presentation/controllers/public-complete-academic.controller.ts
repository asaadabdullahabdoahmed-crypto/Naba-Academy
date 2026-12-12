import { Body, Controller, Post } from '@nestjs/common';
import { CompleteAcademicService } from '../../application/complete-academic.service';
import { SubmitAdmissionDto } from '../dto/complete-academic.dto';
import { IsString, IsUUID, MaxLength } from 'class-validator';

class PublicAdmissionStatusDto {
  @IsUUID('4') applicationId!: string;
  @IsString() @MaxLength(20) nationalId!: string;
}

@Controller()
export class PublicCompleteAcademicController {
  constructor(private readonly academic: CompleteAcademicService) {}

  @Post('public/admissions')
  submit(@Body() dto: SubmitAdmissionDto) {
    return this.academic.submitAdmission(dto.email, dto.nationalId || null, dto.programId || null, null);
  }

  @Post('public/admissions/status')
  status(@Body() dto: PublicAdmissionStatusDto) {
    return this.academic.getPublicAdmissionStatus(dto.applicationId, dto.nationalId);
  }
}
