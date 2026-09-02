import type { Request, Response, NextFunction } from "express";
import { loginSchema } from "../validators/auth.validators.js";
import * as authService from "../services/authService.js";

export async function loginHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const { email, password } = loginSchema.parse(req.body);
    const { token, user } = await authService.login(email, password, req.ip);
    res.json({ token, user });
  } catch (err) {
    next(err);
  }
}

export async function meHandler(req: Request, res: Response) {
  // authenticate middleware has already loaded and attached req.user
  res.json({ user: req.user });
}

export async function logoutHandler(_req: Request, res: Response) {
  // JWTs are stateless in this phase - the client discards the token.
  // A Redis-backed denylist can be added later if immediate server-side
  // revocation becomes a requirement.
  res.json({ message: "Logged out" });
}
