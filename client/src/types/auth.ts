export type UserRoleName =
  | "ADMIN"
  | "FINANCE_MANAGER"
  | "FINANCE_ANALYST"
  | "OPERATIONS"
  | "AUDITOR"
  | "VIEWER";

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  role: UserRoleName;
}

export interface LoginResponse {
  token: string;
  user: AuthUser;
}
