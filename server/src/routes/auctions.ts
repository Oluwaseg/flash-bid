import { Router, type Request } from "express";
import { z } from "zod";
import { errors } from "../lib/errors.js";
import { asyncHandler } from "../lib/async-handler.js";
import { authenticate, type AuthRequest } from "../middleware/auth.js";
import {
  createAuction,
  getAuctionDetail,
  listActivity,
  listAuctions,
  listBids,
} from "../services/auction-service.js";
import { placeBid } from "../services/bid-service.js";

export const auctionsRouter = Router();

function auctionIdParam(req: Request): string {
  const id = req.params.id;
  if (!id) throw errors.notFound("Auction not found");
  return id;
}

const listQuerySchema = z.object({
  status: z.enum(["LIVE", "ENDED", "ALL"]).default("ALL"),
  q: z.string().trim().max(200).default(""),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(12),
});

const createSchema = z.object({
  title: z.string().trim().min(1).max(160),
  description: z.string().trim().min(1).max(5000),
  imageUrl: z.string().url().max(500).nullable().optional(),
  startingPrice: z.number().int().min(0).max(1_000_000_000),
  minIncrement: z.number().int().positive().max(1_000_000_000),
  durationSeconds: z.number().int().min(1).max(60 * 60 * 24 * 30),
  extensionThresholdSeconds: z.number().int().min(0).max(3600).default(30),
  extensionSeconds: z.number().int().min(0).max(3600).default(30),
});

const bidQuerySchema = z.object({
  cursor: z.string().max(200).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

const activityQuerySchema = z.object({
  cursor: z.string().max(300).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(30),
});

const placeBidSchema = z.object({
  amount: z.number().int().positive().max(1_000_000_000),
  expectedVersion: z.number().int().min(0).optional(),
  idempotencyKey: z.string().trim().min(1).max(200).optional(),
});

auctionsRouter.get(
  "/",
  asyncHandler(async (req, res) => {
    res.json(await listAuctions(listQuerySchema.parse(req.query)));
  }),
);

auctionsRouter.post(
  "/",
  authenticate,
  asyncHandler(async (req: AuthRequest, res) => {
    if (!req.auth) throw errors.unauthorized();
    const input = createSchema.parse(req.body);
    const auction = await createAuction(req.auth.id, input);
    res.status(201).json({ auction });
  }),
);

auctionsRouter.get(
  "/:id",
  asyncHandler(async (req, res) => {
    res.json({ auction: await getAuctionDetail(auctionIdParam(req)) });
  }),
);

auctionsRouter.get(
  "/:id/bids",
  asyncHandler(async (req, res) => {
    const query = bidQuerySchema.parse(req.query);
    res.json(await listBids(auctionIdParam(req), query.cursor ?? null, query.limit));
  }),
);

auctionsRouter.get(
  "/:id/activity",
  asyncHandler(async (req, res) => {
    const query = activityQuerySchema.parse(req.query);
    res.json(
      await listActivity(auctionIdParam(req), query.cursor ?? null, query.limit),
    );
  }),
);

auctionsRouter.post(
  "/:id/bids",
  authenticate,
  asyncHandler(async (req: AuthRequest, res) => {
    if (!req.auth) throw errors.unauthorized();
    const body = placeBidSchema.parse(req.body);
    const headerKey = req.header("Idempotency-Key")?.trim();
    const key = headerKey || body.idempotencyKey;
    if (!key) {
      throw errors.validation("Idempotency-Key header is required", {
        header: "Idempotency-Key",
      });
    }

    const result = await placeBid({
      auctionId: auctionIdParam(req),
      userId: req.auth.id,
      amount: body.amount,
      idempotencyKey: key,
      ...(body.expectedVersion !== undefined
        ? { expectedVersion: body.expectedVersion }
        : {}),
    });
    res.status(201).json(result);
  }),
);
