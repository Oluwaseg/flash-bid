import type { NextFunction, Request, Response } from "express";
import { config } from "../config.js";
import { errors } from "../lib/errors.js";
import { verifyToken } from "../services/auth-service.js";

export type AuthUser = { id: string; email: string };

export type AuthRequest = Request & { auth?: AuthUser };

export function authenticate(req: AuthRequest, _res: Response, next: NextFunction): void {
  const token = req.cookies?.[config.cookieName] as string | undefined;
  const payload = verifyToken(token);
  if (!payload) {
    next(errors.unauthorized());
    return;
  }
  req.auth = { id: payload.sub, email: payload.email };
  next();
}

export function setSessionCookie(res: Response, token: string): void {
  res.cookie(config.cookieName, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: config.nodeEnv === "production",
    maxAge: config.jwtTtlSeconds * 1000,
    path: "/",
  });
}

export function clearSessionCookie(res: Response): void {
  res.clearCookie(config.cookieName, {
    httpOnly: true,
    sameSite: "lax",
    secure: config.nodeEnv === "production",
    path: "/",
  });
}
