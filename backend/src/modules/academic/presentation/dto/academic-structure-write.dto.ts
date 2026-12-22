import { IsInt, IsOptional, IsString, IsUUID, Length, Matches, Max, Min } from 'class-validator';

export enum StructureKind {
  Universities = 'universities',
  Colleges = 'colleges',
  Departments = 'departments',
  Programs = 'programs',
  Courses = 'courses',
  Credentials = 'credentials',
}

export class RenameStructureDto {
  @IsString()
  @Length(1, 255)
  @Matches(/\S/)
  nameAr!: string;

  @IsString()
  @Length(1, 255)
  @Matches(/\S/)
  nameEn!: string;
}

export class CreateStructureDto extends RenameStructureDto {
  @IsString()
  @Length(1, 64)
  @Matches(/\S/)
  code!: string;

  @IsOptional()
  @IsUUID('4')
  parentId?: string;

  @IsOptional()
  @IsUUID('4')
  credentialLevelId?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100000)
  sortOrder?: number;
}
