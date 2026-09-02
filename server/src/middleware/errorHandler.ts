import type { NextFunction, Request, Response } from "express";
import { ZodError } from "zod";
import { env } from "../config/env.js";
import { logger } from "../utils/logger.js";

export class AppError extends Error {
  statusCode: number;
  details?: unknown;

  constructor(message: string, statusCode = 400, details?: unknown) {
    super(message);
    this.statusCode = statusCode;
    this.details = details;
  }
}

export function notFoundHandler(req: Request, res: Response) {
  res.status(404).json({
    error: {
      message: "Resource not found",
      path: req.originalUrl,
    },
  });
}

export function errorHandler(err: unknown, req: Request, res: Response, _next: NextFunction) {
  logger.error("Unhandled request error", {
    path: req.originalUrl,
    method: req.method,
    error: err instanceof Error ? err.message : String(err),
  });

  if (err instanceof ZodError) {
    return res.status(422).json({
      error: {
        message: "Validation failed",
        details: err.flatten(),
      },
    });
  }

  if (err instanceof AppError) {
    return res.status(err.statusCode).json({
      error: {
        message: err.message,
        details: err.details,
      },
    });
  }

  const isDev = env.NODE_ENV !== "production";
  res.status(500).json({
    error: {
      message: "Internal server error",
      ...(isDev && err instanceof Error ? { debug: err.message } : {}),
    },
  });
}
