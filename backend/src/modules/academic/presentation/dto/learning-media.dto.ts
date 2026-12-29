import { Type } from 'class-transformer';
import { IsInt, IsNotEmpty, IsString, MaxLength, Min } from 'class-validator';

export class LearningMediaUploadDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  titleAr!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  titleEn!: string;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  displayOrder!: number;
}
