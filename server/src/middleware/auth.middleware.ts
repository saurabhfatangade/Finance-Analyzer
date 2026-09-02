import type { NextFunction, Request, Response } from "express";
import { AppError } from "./errorHandler.js";
import { verifyToken, getUserById } from "../services/authService.js";
import type { UserRoleName } from "../types/roles.js";

/**
 * Verifies the JWT and attaches the authenticated user to req.user.
 * Every request is re-checked against the database (not just the token
 * payload) so a deactivated user is locked out immediately, not just after
 * their token expires.
 */
export async function authenticate(req: Request, _res: Response, next: NextFunction) {
  try {
    const header = req.headers.authorization;
    if (!header || !header.startsWith("Bearer ")) {
      throw new AppError("Authentication required", 401);
    }

    const token = header.slice("Bearer ".length);
    const payload = verifyToken(token);

    const user = await getUserById(payload.sub);
    if (!user) {
      throw new AppError("Session is no longer valid", 401);
    }

    req.user = user;
    next();
  } catch (err) {
    if (err instanceof AppError) return next(err);
    next(new AppError("Invalid or expired session", 401));
  }
}

/**
 * Backend-authoritative RBAC gate. Always used server-side even when the
 * frontend also hides UI for a role — the frontend check is UX only.
 *
 * Usage: router.post("/payouts/:id/approve", authenticate, authorize("ADMIN", "FINANCE_MANAGER"), handler)
 */
export function authorize(...allowedRoles: UserRoleName[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user) {
      return next(new AppError("Authentication required", 401));
    }
    if (!allowedRoles.includes(req.user.role)) {
      return next(new AppError("You do not have permission to perform this action", 403));
    }
    next();
  };
}
