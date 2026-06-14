// Role types for RBAC
export type UserRole = 'admin' | 'operator' | 'viewer';

export interface RoleContextType {
  role: UserRole | null;
  setRole: (role: UserRole | null) => void;
  // Sessions this principal may manage; null/empty = all sessions.
  allowedSessions: string[] | null;
  setAllowedSessions: (sessions: string[] | null) => void;
  isAdmin: boolean;
  isOperator: boolean;
  isViewer: boolean;
  canWrite: boolean;
}
