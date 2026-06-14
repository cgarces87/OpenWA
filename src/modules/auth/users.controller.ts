import { Controller, Get, Post, Put, Delete, Body, Param, HttpCode, HttpStatus } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { UserService } from './user.service';
import { CreateUserDto, UpdateUserDto, UserResponseDto } from './dto/user.dto';
import { RequireRole } from './decorators/auth.decorators';
import { ApiKeyRole } from './entities/api-key.entity';
import { User } from './entities/user.entity';

@ApiTags('auth')
@ApiBearerAuth()
@Controller('auth/users')
@RequireRole(ApiKeyRole.ADMIN)
export class UsersController {
  constructor(private readonly userService: UserService) {}

  private toResponse(u: User): UserResponseDto {
    return {
      id: u.id,
      username: u.username,
      role: u.role,
      allowedSessions: u.allowedSessions || undefined,
      isActive: u.isActive,
      lastLoginAt: u.lastLoginAt || undefined,
      createdAt: u.createdAt,
    };
  }

  @Get()
  @ApiOperation({ summary: 'List dashboard users (admin only)' })
  @ApiResponse({ status: 200, type: [UserResponseDto] })
  async findAll(): Promise<UserResponseDto[]> {
    const users = await this.userService.findAll();
    return users.map(u => this.toResponse(u));
  }

  @Post()
  @ApiOperation({ summary: 'Create a dashboard user (admin only)' })
  @ApiResponse({ status: 201, type: UserResponseDto })
  async create(@Body() dto: CreateUserDto): Promise<UserResponseDto> {
    return this.toResponse(await this.userService.create(dto));
  }

  @Put(':id')
  @ApiOperation({ summary: 'Update a dashboard user (admin only)' })
  @ApiResponse({ status: 200, type: UserResponseDto })
  async update(@Param('id') id: string, @Body() dto: UpdateUserDto): Promise<UserResponseDto> {
    return this.toResponse(await this.userService.update(id, dto));
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a dashboard user (admin only)' })
  @ApiResponse({ status: 204, description: 'User deleted' })
  async delete(@Param('id') id: string): Promise<void> {
    await this.userService.delete(id);
  }
}
