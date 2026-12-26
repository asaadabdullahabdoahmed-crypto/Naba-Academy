import { IsNotEmpty, IsString, IsOptional, MaxLength } from 'class-validator';

export class VerifyEmailDto {
  @IsString({ message: 'Verification token must be a string' })
  @IsNotEmpty({ message: 'Verification token cannot be empty' })
  token!: string;

  @IsOptional()
  @IsString()
  @MaxLength(128)
  password?: string;
}
