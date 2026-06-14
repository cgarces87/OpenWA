import { IsString, IsOptional, IsEnum, IsArray, IsBoolean, MinLength, MaxLength, Matches } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ApiKeyRole } from '../entities/api-key.entity';

export class LoginDto {
  @ApiProperty({ example: 'admin' })
  @IsString()
  username: string;

  @ApiProperty({ example: 'secret' })
  @IsString()
  password: string;
}

export class CreateUserDto {
  @ApiProperty({ description: 'Login username (lowercase letters, numbers, ., _, -)', example: 'jdoe' })
  @IsString()
  @MinLength(3)
  @MaxLength(50)
  @Matches(/^[a-z0-9._-]+$/, { message: 'username may only contain lowercase letters, numbers, dot, underscore and hyphen' })
  username: string;

  @ApiProperty({ minLength: 6, example: 'changeme123' })
  @IsString()
  @MinLength(6)
  @MaxLength(100)
  password: string;

  @ApiPropertyOptional({ enum: ApiKeyRole, default: ApiKeyRole.VIEWER })
  @IsOptional()
  @IsEnum(ApiKeyRole)
  role?: ApiKeyRole;

  @ApiPropertyOptional({ description: 'Allowed session IDs (empty = all sessions)' })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  allowedSessions?: string[];
}

export class UpdateUserDto {
  @ApiPropertyOptional({ minLength: 6, description: 'New password (optional)' })
  @IsOptional()
  @IsString()
  @MinLength(6)
  @MaxLength(100)
  password?: string;

  @ApiPropertyOptional({ enum: ApiKeyRole })
  @IsOptional()
  @IsEnum(ApiKeyRole)
  role?: ApiKeyRole;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  allowedSessions?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class UserResponseDto {
  @ApiProperty() id: string;
  @ApiProperty() username: string;
  @ApiProperty({ enum: ApiKeyRole }) role: ApiKeyRole;
  @ApiPropertyOptional() allowedSessions?: string[];
  @ApiProperty() isActive: boolean;
  @ApiPropertyOptional() lastLoginAt?: Date;
  @ApiProperty() createdAt: Date;
}
