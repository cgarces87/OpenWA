import { Injectable, CanActivate, ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Request } from 'express';
import { AuthService } from '../auth.service';
import { UserService } from '../user.service';
import { JwtService } from '../jwt.service';
import { ApiKey, ApiKeyRole } from '../entities/api-key.entity';
import { REQUIRED_ROLE_KEY, PUBLIC_KEY } from '../decorators/auth.decorators';
import { Principal, roleSatisfies, isSessionAllowed } from '../principal';

/**
 * Unified authentication guard. Accepts EITHER a dashboard user JWT
 * (Authorization: Bearer <jwt>) or an API key (X-API-Key, or Bearer fallback).
 * Resolves a {@link Principal} and enforces required role + allowedSessions.
 */
@Injectable()
export class ApiKeyGuard implements CanActivate {
  constructor(
    private readonly authService: AuthService,
    private readonly userService: UserService,
    private readonly jwtService: JwtService,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(PUBLIC_KEY, [context.getHandler(), context.getClass()]);
    if (isPublic) {
      return true;
    }

    const request = context.switchToHttp().getRequest<Request & { apiKey?: ApiKey; principal?: Principal }>();
    const sessionId = (request.params['sessionId'] || request.params['id']) as string | undefined;
    const clientIp = this.getClientIp(request);

    const principal = await this.resolvePrincipal(request, clientIp, sessionId);

    // Role check
    const requiredRole = this.reflector.getAllAndOverride<ApiKeyRole>(REQUIRED_ROLE_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (requiredRole && !roleSatisfies(principal.role, requiredRole)) {
      throw new UnauthorizedException(`Insufficient permissions. Required: ${requiredRole}`);
    }

    // Per-session restriction (applies to routes carrying a session id)
    if (sessionId && !isSessionAllowed(principal, sessionId)) {
      throw new UnauthorizedException('Not authorized for this session');
    }

    request.principal = principal;
    return true;
  }

  /**
   * Resolve the request credential to a Principal. Also stashes the validated
   * ApiKey entity on the request (request.apiKey) for @CurrentApiKey() compat.
   */
  private async resolvePrincipal(
    request: Request & { apiKey?: ApiKey },
    clientIp: string,
    sessionId?: string,
  ): Promise<Principal> {
    const xApiKey = request.headers['x-api-key'] as string | undefined;
    if (xApiKey) {
      const apiKey = await this.authService.validateApiKey(xApiKey, clientIp, sessionId);
      request.apiKey = apiKey;
      return this.principalFromApiKey(apiKey);
    }

    const bearer = this.extractBearer(request);
    if (bearer) {
      // Prefer a dashboard user JWT
      const payload = this.jwtService.verify(bearer);
      if (payload) {
        const user = await this.userService.findById(payload.sub);
        if (!user || !user.isActive) {
          throw new UnauthorizedException('User not found or inactive');
        }
        return {
          type: 'user',
          id: user.id,
          username: user.username,
          role: user.role,
          allowedSessions: user.allowedSessions,
        };
      }
      // Fallback: the bearer value might be a raw API key (legacy clients)
      const apiKey = await this.authService.validateApiKey(bearer, clientIp, sessionId);
      request.apiKey = apiKey;
      return this.principalFromApiKey(apiKey);
    }

    throw new UnauthorizedException('Authentication required');
  }

  private principalFromApiKey(apiKey: ApiKey): Principal {
    return {
      type: 'apikey',
      id: apiKey.id,
      role: apiKey.role,
      allowedSessions: apiKey.allowedSessions,
    };
  }

  private extractBearer(request: Request): string | undefined {
    const authHeader = request.headers['authorization'];
    if (authHeader?.startsWith('Bearer ')) {
      return authHeader.substring(7);
    }
    return undefined;
  }

  private getClientIp(request: Request): string {
    const forwarded = request.headers['x-forwarded-for'];
    if (forwarded) {
      return (forwarded as string).split(',')[0].trim();
    }
    return request.ip || request.socket.remoteAddress || '';
  }
}
