import { Router } from "express";
import rateLimit from "express-rate-limit";
import { loginHandler, meHandler, logoutHandler } from "../controllers/auth.controller.js";
import { authenticate } from "../middleware/auth.middleware.js";

export const authRouter = Router();

// Stricter than the global limiter, to slow down credential-stuffing/brute
// force attempts against login specifically.
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: { message: "Too many login attempts. Try again later." } },
});

authRouter.post("/login", loginLimiter, loginHandler);
authRouter.get("/me", authenticate, meHandler);
authRouter.post("/logout", authenticate, logoutHandler);
