import type { NextFunction, Request, Response } from "express";
import { ZodError } from "zod";
import { AppError, errors, isPrismaKnownError } from "../lib/errors.js";

export function apiNotFound(req: Request, _res: Response, next: NextFunction): void {
  next(errors.notFound(`Unknown endpoint: ${req.method} ${req.originalUrl}`));
}

export function errorHandler(
  error: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
): void {
  let appError: AppError;

  if (error instanceof AppError) {
    appError = error;
  } else if (error instanceof SyntaxError && "body" in error) {
    appError = errors.validation("Invalid JSON body");
  } else if (error instanceof ZodError) {
    appError = errors.validation("Request validation failed", error.flatten());
  } else if (isPrismaKnownError(error, "P2025")) {
    appError = errors.notFound("Record not found");
  } else if (isPrismaKnownError(error, "P2002")) {
    appError = errors.conflict("A unique constraint was violated");
  } else {
    console.error("[flashbid] Unhandled error:", error);
    appError = new AppError(500, "INTERNAL_ERROR", "Internal server error");
  }

  res.status(appError.status).json({
    error: {
      code: appError.code,
      message: appError.message,
      details: appError.details,
      auction: appError.auction,
    },
  });
}
