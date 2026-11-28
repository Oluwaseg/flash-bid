import { Router } from "express";
import { asyncHandler } from "../lib/async-handler.js";
import { errors } from "../lib/errors.js";
import { prisma } from "../lib/prisma.js";
import { auctionSummary, bid as serializeBid } from "../lib/serializers.js";
import { authenticate, type AuthRequest } from "../middleware/auth.js";
import { auctionInclude } from "../services/auction-service.js";
import { watcherCount } from "../services/presence-service.js";

export const meRouter = Router();

meRouter.use(authenticate);

meRouter.get(
  "/bids",
  asyncHandler(async (req: AuthRequest, res) => {
    if (!req.auth) throw errors.unauthorized();
    const rows = await prisma.bid.findMany({
      where: { bidderId: req.auth.id },
      include: {
        bidder: { select: { id: true, displayName: true } },
        auction: { include: auctionInclude },
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    });

    const items = await Promise.all(
      rows.map(async (row) => ({
        ...serializeBid(row),
        auction: auctionSummary(
          {
            ...row.auction,
            leader: row.auction.bids[0]?.bidder ?? null,
          },
          await watcherCount(row.auctionId),
        ),
      })),
    );
    res.json({ items });
  }),
);

meRouter.get(
  "/auctions",
  asyncHandler(async (req: AuthRequest, res) => {
    if (!req.auth) throw errors.unauthorized();
    const rows = await prisma.auction.findMany({
      where: { sellerId: req.auth.id },
      include: auctionInclude,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    });

    const items = await Promise.all(
      rows.map(async (row) =>
        auctionSummary(
          { ...row, leader: row.bids[0]?.bidder ?? null },
          await watcherCount(row.id),
        ),
      ),
    );
    res.json({ items });
  }),
);
