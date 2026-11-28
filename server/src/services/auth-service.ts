import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { config } from "../config.js";
import { errors } from "../lib/errors.js";
import { prisma } from "../lib/prisma.js";
import { user as serializeUser } from "../lib/serializers.js";
import type { UserDTO } from "../types.js";

export type AuthPayload = { sub: string; email: string };

export function signToken(user: { id: string; email: string }): string {
  const payload: AuthPayload = { sub: user.id, email: user.email };
  return jwt.sign(payload, config.jwtSecret, {
    expiresIn: config.jwtTtlSeconds,
  });
}

export function verifyToken(token: string | undefined): AuthPayload | null {
  if (!token) return null;
  try {
    const decoded = jwt.verify(token, config.jwtSecret);
    if (
      typeof decoded === "object" &&
      decoded !== null &&
      typeof decoded.sub === "string" &&
      typeof decoded.email === "string"
    ) {
      return { sub: decoded.sub, email: decoded.email };
    }
    return null;
  } catch {
    return null;
  }
}

export async function registerUser(input: {
  email: string;
  password: string;
  displayName: string;
}): Promise<{ user: UserDTO; token: string }> {
  const email = input.email.trim().toLowerCase();
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) throw errors.conflict("An account with that email already exists");

  const passwordHash = await bcrypt.hash(input.password, 10);
  const created = await prisma.user.create({
    data: {
      email,
      passwordHash,
      displayName: input.displayName.trim(),
      credits: 10000,
    },
  });

  return { user: serializeUser(created), token: signToken(created) };
}

export async function loginUser(input: {
  email: string;
  password: string;
}): Promise<{ user: UserDTO; token: string }> {
  const email = input.email.trim().toLowerCase();
  const found = await prisma.user.findUnique({ where: { email } });
  if (!found || !(await bcrypt.compare(input.password, found.passwordHash))) {
    throw errors.unauthorized("Invalid email or password");
  }
  return { user: serializeUser(found), token: signToken(found) };
}

export async function getUserById(id: string): Promise<UserDTO> {
  const found = await prisma.user.findUnique({ where: { id } });
  if (!found) throw errors.unauthorized();
  return serializeUser(found);
}
