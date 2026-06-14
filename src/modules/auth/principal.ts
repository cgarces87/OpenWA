import { ApiKeyRole } from './entities/api-key.entity';

/**
 * Unified authenticated identity, resolved from either a dashboard User (JWT)
 * or an ApiKey (X-API-Key). Both carry the same role + allowedSessions model so
 * downstream code can authorize uniformly.
 */
export interface Principal {
  type: 'user' | 'apikey';
  id: string;
  username?: string;
  role: ApiKeyRole;
  allowedSessions: string[] | null;
}

const ROLE_RANK: Record<ApiKeyRole, number> = {
  [ApiKeyRole.VIEWER]: 1,
  [ApiKeyRole.OPERATOR]: 2,
  [ApiKeyRole.ADMIN]: 3,
};

export function roleSatisfies(role: ApiKeyRole, required: ApiKeyRole): boolean {
  return ROLE_RANK[role] >= ROLE_RANK[required];
}

/** null/empty allowedSessions = unrestricted (all sessions). */
export function isSessionAllowed(principal: Pick<Principal, 'allowedSessions'>, sessionId: string): boolean {
  if (!principal.allowedSessions || principal.allowedSessions.length === 0) return true;
  return principal.allowedSessions.includes(sessionId);
}
