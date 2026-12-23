import { IsEmail, IsNotEmpty, IsString, IsOptional, IsIn } from 'class-validator';

export class LoginDto {
  @IsEmail({}, { message: 'A valid email address is required' })
  @IsNotEmpty({ message: 'Email address cannot be empty' })
  email!: string;

  @IsString({ message: 'Password must be a string' })
  @IsNotEmpty({ message: 'Password cannot be empty' })
  password!: string;

  @IsOptional()
  @IsIn([
    'system_admin',
    'college_dean',
    'department_head',
    'instructor',
    'student',
  ])
  activeRole?: string;
}
