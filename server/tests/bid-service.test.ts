import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, test } from "node:test";
import { AppError } from "../src/lib/errors.js";
import { prisma } from "../src/lib/prisma.js";
import { closeRedis } from "../src/lib/redis.js";
import { getAuctionDetail } from "../src/services/auction-service.js";
import { placeBid } from "../src/services/bid-service.js";

const suffix = randomUUID().slice(0, 8);
const bidderEmail = `test-bidder-${suffix}@flashbid.dev`;
const sellerEmail = `test-seller-${suffix}@flashbid.dev`;
let bidderId = "";
let sellerId = "";
let auctionId = "";

before(async () => {
  const [bidder, seller] = await Promise.all([
    prisma.user.create({
      data: {
        email: bidderEmail,
        displayName: "Test Bidder",
        passwordHash: "unused",
        credits: 10000,
      },
    }),
    prisma.user.create({
      data: {
        email: sellerEmail,
        displayName: "Test Seller",
        passwordHash: "unused",
        credits: 10000,
      },
    }),
  ]);
  bidderId = bidder.id;
  sellerId = seller.id;

  const auction = await prisma.auction.create({
    data: {
      sellerId,
      title: `Bid service test ${suffix}`,
      description: "Temporary integration-test auction",
      startingPrice: 100,
      currentPrice: 100,
      minIncrement: 10,
      startsAt: new Date(),
      endsAt: new Date(Date.now() + 3_600_000),
      status: "LIVE",
      extensionThresholdSeconds: 30,
      extensionSeconds: 30,
    },
  });
  auctionId = auction.id;
});

after(async () => {
  await prisma.auction.deleteMany({ where: { id: auctionId } });
  await prisma.user.deleteMany({
    where: { id: { in: [bidderId, sellerId] } },
  });
  await prisma.$disconnect();
  await closeRedis();
});

test("replaying an Idempotency-Key returns the original bid and never inserts twice", async () => {
  const key = randomUUID();
  const first = await placeBid({
    auctionId,
    userId: bidderId,
    amount: 110,
    idempotencyKey: key,
  });
  const replay = await placeBid({
    auctionId,
    userId: bidderId,
    amount: 110,
    idempotencyKey: key,
  });

  assert.equal(first.duplicate, false);
  assert.equal(replay.duplicate, true);
  assert.equal(replay.bid.id, first.bid.id);
  assert.equal(replay.bid.sequence, first.bid.sequence);

  const bids = await prisma.bid.findMany({ where: { auctionId } });
  assert.equal(bids.length, 1);
});

test("a stale expectedVersion is rejected with the current auction in the error", async () => {
  const current = await getAuctionDetail(auctionId);

  await assert.rejects(
    () =>
      placeBid({
        auctionId,
        userId: bidderId,
        amount: current.currentPrice + current.minIncrement,
        idempotencyKey: randomUUID(),
        expectedVersion: current.version - 1,
      }),
    (error: unknown) => {
      assert.ok(error instanceof AppError);
      assert.equal(error.code, "STALE_STATE");
      assert.ok(error.auction);
      assert.equal(error.auction.id, auctionId);
      assert.equal(error.auction.version, current.version);
      return true;
    },
  );

  const bids = await prisma.bid.findMany({ where: { auctionId } });
  assert.equal(bids.length, 1);
});
