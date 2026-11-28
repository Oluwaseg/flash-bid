import bcrypt from "bcryptjs";
import { prisma } from "../src/lib/prisma.js";

const DEMO_EMAILS = [
  "alice@flashbid.dev",
  "bob@flashbid.dev",
  "carol@flashbid.dev",
  "dave@flashbid.dev",
  "erin@flashbid.dev",
] as const;

const passwordHash = bcrypt.hashSync("password123", 10);

async function upsertUser(email: string, displayName: string, credits = 10000) {
  return prisma.user.upsert({
    where: { email },
    update: { displayName, credits, passwordHash },
    create: { email, displayName, credits, passwordHash },
  });
}

async function main(): Promise<void> {
  console.log("[seed] Resetting auctions, bids, activity and notifications...");
  await prisma.auction.deleteMany();

  const demo = await Promise.all(
    DEMO_EMAILS.map((email, index) =>
      upsertUser(
        email,
        email.split("@")[0] ?? `user${index + 1}`,
      ),
    ),
  );
  const alice = demo[0];
  const bob = demo[1];
  if (!alice || !bob) throw new Error("Demo accounts were not created");

  const bidders = await Promise.all(
    Array.from({ length: 100 }, (_, index) => {
      const number = String(index + 1).padStart(3, "0");
      return upsertUser(
        `bidder${number}@flashbid.dev`,
        `Bidder ${number}`,
      );
    }),
  );
  void bidders;

  const now = Date.now();
  const base = {
    sellerId: alice.id,
    description: "A carefully described fictional lot for the FlashBid demo.",
    version: 0,
  };

  await prisma.auction.create({
    data: {
      ...base,
      title: "Vintage Leica M6 Film Camera",
      description:
        "A beautifully preserved Leica M6 with a 50mm lens. Anti-sniping demo: bids in the final 30 seconds extend the auction.",
      imageUrl: null,
      startingPrice: 500,
      currentPrice: 500,
      minIncrement: 10,
      startsAt: new Date(now),
      endsAt: new Date(now + 90_000),
      extensionThresholdSeconds: 30,
      extensionSeconds: 30,
      activities: {
        create: {
          type: "AUCTION_CREATED",
          payload: { title: "Vintage Leica M6 Film Camera" },
        },
      },
    },
  });

  await prisma.auction.create({
    data: {
      ...base,
      sellerId: bob.id,
      title: "Rare Mechanical Keyboard",
      description:
        "A vintage mechanical keyboard with original keycaps. Also uses anti-sniping so late bids keep the auction open.",
      startingPrice: 300,
      currentPrice: 300,
      minIncrement: 10,
      startsAt: new Date(now),
      endsAt: new Date(now + 95_000),
      extensionThresholdSeconds: 20,
      extensionSeconds: 20,
      activities: {
        create: {
          type: "AUCTION_CREATED",
          payload: { title: "Rare Mechanical Keyboard" },
        },
      },
    },
  });

  await prisma.auction.create({
    data: {
      ...base,
      title: "Antique Brass Telescope",
      description: "A telescope demo lot that stays live long enough to explore.",
      startingPrice: 120,
      currentPrice: 120,
      minIncrement: 5,
      startsAt: new Date(now),
      endsAt: new Date(now + 3_600_000),
      activities: {
        create: {
          type: "AUCTION_CREATED",
          payload: { title: "Antique Brass Telescope" },
        },
      },
    },
  });

  await prisma.auction.create({
    data: {
      ...base,
      title: "Load Test Arena",
      description:
        "Dedicated long-running auction for npm run load:test. Fire 100 concurrent bidders here.",
      startingPrice: 100,
      currentPrice: 100,
      minIncrement: 10,
      startsAt: new Date(now),
      endsAt: new Date(now + 7_200_000),
      activities: {
        create: {
          type: "AUCTION_CREATED",
          payload: { title: "Load Test Arena" },
        },
      },
    },
  });

  await prisma.auction.create({
    data: {
      ...base,
      sellerId: bob.id,
      title: "Vintage Jazz Vinyl Collection",
      description: "A boxed set of first-pressing jazz records.",
      startingPrice: 80,
      currentPrice: 80,
      minIncrement: 5,
      startsAt: new Date(now),
      endsAt: new Date(now + 21_600_000),
      activities: {
        create: {
          type: "AUCTION_CREATED",
          payload: { title: "Vintage Jazz Vinyl Collection" },
        },
      },
    },
  });

  await prisma.auction.create({
    data: {
      ...base,
      sellerId: bob.id,
      title: "Classic Polaroid Camera (Ended)",
      description: "An already-ended auction demonstrating the ENDED state.",
      startingPrice: 350,
      currentPrice: 420,
      minIncrement: 10,
      startsAt: new Date(now - 7_200_000),
      endsAt: new Date(now - 3_600_000),
      status: "ENDED",
      version: 1,
      winnerId: alice.id,
      bids: {
        create: {
          bidderId: alice.id,
          amount: 420,
          sequence: 1,
          status: "WINNING",
          idempotencyKey: "seed-ended-alice",
        },
      },
      activities: {
        create: [
          {
            type: "AUCTION_CREATED",
            payload: { title: "Classic Polaroid Camera (Ended)" },
          },
          {
            type: "AUCTION_ENDED",
            payload: {
              winnerId: alice.id,
              finalPrice: 420,
              version: 1,
            },
          },
        ],
      },
    },
  });

  const [users, auctions, bids] = await Promise.all([
    prisma.user.count(),
    prisma.auction.count(),
    prisma.bid.count(),
  ]);
  console.log(
    `[seed] Ready: ${users} users (5 demo + 100 bidders), ${auctions} auctions, ${bids} seeded bid.`,
  );
  console.log("[seed] Demo password for all accounts: password123");
}

main()
  .catch((error: unknown) => {
    console.error("[seed] Failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
