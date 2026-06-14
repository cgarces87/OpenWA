import { Controller, Post, Get, Body, Headers, HttpCode, HttpStatus, UnauthorizedException } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiHeader } from '@nestjs/swagger';
import { AuthService } from './auth.service';
import { UserService } from './user.service';
import { JwtService } from './jwt.service';
import { LoginDto } from './dto/user.dto';
import { Public, CurrentPrincipal } from './decorators/auth.decorators';
import type { Principal } from './principal';
import { createLogger } from '../../common/services/logger.service';

@ApiTags('auth')
@Controller('auth')
export class AuthValidateController {
  private readonly logger = createLogger('AuthValidateController');

  constructor(
    private readonly authService: AuthService,
    private readonly userService: UserService,
    private readonly jwtService: JwtService,
  ) {}

  @Post('login')
  @Public()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Log in with username and password' })
  @ApiResponse({ status: 200, description: 'Returns a JWT and the user profile' })
  @ApiResponse({ status: 401, description: 'Invalid credentials' })
  async login(@Body() dto: LoginDto): Promise<{
    token: string;
    user: { id: string; username: string; role: string; allowedSessions: string[] | null };
  }> {
    const user = await this.userService.verifyCredentials(dto.username, dto.password);
    if (!user) {
      throw new UnauthorizedException('Invalid username or password');
    }
    const token = this.jwtService.sign({ sub: user.id, username: user.username, role: user.role });
    return {
      token,
      user: { id: user.id, username: user.username, role: user.role, allowedSessions: user.allowedSessions },
    };
  }

  @Get('me')
  @ApiOperation({ summary: 'Get the current authenticated principal' })
  @ApiResponse({ status: 200, description: 'Current principal (user or api key)' })
  me(@CurrentPrincipal() principal?: Principal): {
    type: string;
    id: string;
    username?: string;
    role: string;
    allowedSessions: string[] | null;
  } {
    if (!principal) {
      throw new UnauthorizedException();
    }
    return {
      type: principal.type,
      id: principal.id,
      username: principal.username,
      role: principal.role,
      allowedSessions: principal.allowedSessions,
    };
  }

  @Post('validate')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Validate an API key' })
  @ApiHeader({ name: 'X-API-Key', description: 'API key to validate' })
  @ApiResponse({ status: 200, description: 'API key is valid' })
  @ApiResponse({ status: 401, description: 'Invalid or missing API key' })
  async validate(@Headers('x-api-key') apiKey?: string): Promise<{ valid: boolean; role?: string }> {
    if (!apiKey) {
      return { valid: false };
    }
    try {
      const keyEntity = await this.authService.validateApiKey(apiKey);
      if (keyEntity && keyEntity.isActive) {
        return { valid: true, role: keyEntity.role };
      }
      return { valid: false };
    } catch (error) {
      this.logger.warn('API key validation error', { error: error instanceof Error ? error.message : String(error) });
      return { valid: false };
    }
  }
}
