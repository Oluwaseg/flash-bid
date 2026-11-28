import { Router } from "express";
import { z } from "zod";
import { asyncHandler } from "../lib/async-handler.js";
import {
  authenticate,
  clearSessionCookie,
  setSessionCookie,
  type AuthRequest,
} from "../middleware/auth.js";
import {
  getUserById,
  loginUser,
  registerUser,
} from "../services/auth-service.js";

export const authRouter = Router();

const registerSchema = z.object({
  email: z.string().trim().email().max(200),
  password: z.string().min(8).max(200),
  displayName: z.string().trim().min(1).max(80),
});

const loginSchema = z.object({
  email: z.string().trim().email().max(200),
  password: z.string().min(1).max(200),
});

authRouter.post(
  "/register",
  asyncHandler(async (req, res) => {
    const input = registerSchema.parse(req.body);
    const { user, token } = await registerUser(input);
    setSessionCookie(res, token);
    res.status(201).json({ user });
  }),
);

authRouter.post(
  "/login",
  asyncHandler(async (req, res) => {
    const input = loginSchema.parse(req.body);
    const { user, token } = await loginUser(input);
    setSessionCookie(res, token);
    res.json({ user });
  }),
);

authRouter.post("/logout", (_req, res) => {
  clearSessionCookie(res);
  res.json({ ok: true });
});

authRouter.get(
  "/me",
  authenticate,
  asyncHandler(async (req: AuthRequest, res) => {
    if (!req.auth) throw new Error("Missing auth context");
    res.json({ user: await getUserById(req.auth.id) });
  }),
);
