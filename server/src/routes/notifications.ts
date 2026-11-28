import { Router } from "express";
import { z } from "zod";
import { asyncHandler } from "../lib/async-handler.js";
import { errors } from "../lib/errors.js";
import { authenticate, type AuthRequest } from "../middleware/auth.js";
import {
  listNotifications,
  markNotificationsRead,
} from "../services/notification-service.js";

export const notificationsRouter = Router();

notificationsRouter.use(authenticate);

const listSchema = z.object({
  unreadOnly: z
    .enum(["true", "false"])
    .default("false")
    .transform((value) => value === "true"),
  limit: z.coerce.number().int().min(1).max(100).default(30),
});

const readSchema = z.object({
  ids: z.array(z.string().min(1)).max(200).optional(),
});

notificationsRouter.get(
  "/",
  asyncHandler(async (req: AuthRequest, res) => {
    if (!req.auth) throw errors.unauthorized();
    const query = listSchema.parse(req.query);
    res.json(
      await listNotifications(req.auth.id, query.unreadOnly, query.limit),
    );
  }),
);

notificationsRouter.post(
  "/read",
  asyncHandler(async (req: AuthRequest, res) => {
    if (!req.auth) throw errors.unauthorized();
    const body = readSchema.parse(req.body ?? {});
    await markNotificationsRead(req.auth.id, body.ids);
    res.json({ ok: true });
  }),
);
