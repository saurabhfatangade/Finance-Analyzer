import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";
import { prisma } from "../config/prisma.js";
import { env } from "../config/env.js";
import { AppError } from "../middleware/errorHandler.js";
import { logger } from "../utils/logger.js";
import { isUserRoleName, type UserRoleName } from "../types/roles.js";
import type { AuthenticatedUser } from "../types/express.js";

interface JwtPayload {
  sub: string;
  email: string;
  role: UserRoleName;
}

function toAuthenticatedUser(user: {
  id: string;
  email: string;
  name: string;
  role: string;
}): AuthenticatedUser {
  if (!isUserRoleName(user.role)) {
    // Defensive: should be unreachable given the DB enum, but never trust
    // a role string blindly when it flows into authorization decisions.
    throw new AppError("User has an invalid role", 500);
  }
  return { id: user.id, email: user.email, name: user.name, role: user.role };
}

async function recordAuditEvent(params: {
  userId: string | null;
  action: string;
  result: "SUCCESS" | "FAILURE";
  ip?: string;
}) {
  try {
    await prisma.auditLog.create({
      data: {
        userId: params.userId ?? undefined,
        action: params.action,
        entity: "AUTH",
        result: params.result,
        ip: params.ip,
      },
    });
  } catch (err) {
    // Audit logging must never take down the auth flow. Log and move on.
    logger.error("Failed to write audit log", {
      action: params.action,
      error: err instanceof Error ? err.message : String(err),
    });
  }
}

export function signToken(user: AuthenticatedUser): string {
  const payload: JwtPayload = { sub: user.id, email: user.email, role: user.role };
  return jwt.sign(payload, env.JWT_SECRET, {
    expiresIn: env.JWT_EXPIRES_IN as jwt.SignOptions["expiresIn"],
  });
}

export function verifyToken(token: string): JwtPayload {
  return jwt.verify(token, env.JWT_SECRET) as JwtPayload;
}

export async function login(
  email: string,
  password: string,
  ip?: string
): Promise<{ token: string; user: AuthenticatedUser }> {
  const user = await prisma.user.findUnique({ where: { email } });

  if (!user || !user.isActive) {
    await recordAuditEvent({ userId: null, action: "LOGIN_FAILED", result: "FAILURE", ip });
    throw new AppError("Invalid email or password", 401);
  }

  const passwordMatches = await bcrypt.compare(password, user.passwordHash);
  if (!passwordMatches) {
    await recordAuditEvent({ userId: user.id, action: "LOGIN_FAILED", result: "FAILURE", ip });
    throw new AppError("Invalid email or password", 401);
  }

  const authenticatedUser = toAuthenticatedUser(user);
  const token = signToken(authenticatedUser);

  await recordAuditEvent({ userId: user.id, action: "LOGIN_SUCCESS", result: "SUCCESS", ip });

  return { token, user: authenticatedUser };
}

export async function getUserById(id: string): Promise<AuthenticatedUser | null> {
  const user = await prisma.user.findUnique({ where: { id } });
  if (!user || !user.isActive) return null;
  return toAuthenticatedUser(user);
}
