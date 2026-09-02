import type { UserRoleName } from "../types/roles.js";

export interface AuthenticatedUser {
  id: string;
  email: string;
  name: string;
  role: UserRoleName;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
    }
  }
}

export {};
