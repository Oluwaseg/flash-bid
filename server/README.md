# FlashBid server

Real-time auction/bidding engine implementing [`docs/API.md`](../docs/API.md).
Node.js + TypeScript, Express, Socket.IO (Redis adapter), Prisma/PostgreSQL,
Redis, BullMQ, Zod, JWT cookies.

## Quick start

From `server/`:

```bash
npm install
cp .env.example .env            # .env is already present for local dev
npx prisma generate
npx prisma migrate dev --name init
npm run db:seed
npm run dev                     # http://localhost:4000
```

`.env` defaults match the locally provided services:

```dotenv
DATABASE_URL="postgresql://flashbid:flashbid@127.0.0.1:55432/flashbid?schema=public"
REDIS_URL="redis://127.0.0.1:6379"
JWT_SECRET="dev-secret-change-me"
PORT=4000
CLIENT_ORIGIN="http://localhost:3000"
```

Seeded demo accounts: `alice@flashbid.dev` … `erin@flashbid.dev`, plus
`bidder001@flashbid.dev` … `bidder100@flashbid.dev`. Password for all:
`password123`; each starts with 10,000 credits. Six auctions are seeded,
including two that end in ~90 seconds (anti-sniping demo), a long-running
`Load Test Arena`, and one already-ended auction.

## Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | TS watch mode for API + Socket.IO + workers |
| `npm run build` | `tsc --noEmit` typecheck/build gate |
| `npm start` | Run the server with `tsx` |
| `npm test` | Focused idempotency + stale-version integration tests |
| `npm run db:seed` | Idempotent demo/load-test data reset |
| `npm run load:test` | 100 concurrent bidders with duplicate keys and stale versions |
| `npm run db:migrate` | Prisma dev migration |

Start the server before running `npm run load:test` (override the target with
`API_URL=http://localhost:4000/api`). Re-run `npm run db:seed` between load
tests for a pristine price ladder.

## Design notes

- **Atomic bids** — `placeBid` opens an interactive Prisma transaction, takes
  `SELECT … FOR UPDATE` on the auction row, checks status/end time,
  `expectedVersion`, minimum increment, self-bid and credits, then writes the
  bid, increments `version`, marks the previous winner `OUTBID`, records
  activity and notifies the outbid bidder. Sequence numbers come from the
  auction version and are unique per auction.
- **Idempotency** — Redis caches the original result for 10 minutes; the DB
  unique `(bidderId, idempotencyKey)` index is the source of truth. Replays
  return the original bid with `duplicate: true`; P2002 races replay the
  winning insert instead of creating a second bid. Reusing a key for a
  different auction/amount returns `IDEMPOTENCY_CONFLICT`.
- **Closing** — each auction gets a delayed BullMQ `close-auction` job whose id
  encodes `endsAt`. Anti-sniping extends `endsAt` and re-arms the job. The
  worker takes the same row lock, re-checks `endsAt`, and only then sets
  `ENDED`/`winnerId`, writes `AUCTION_ENDED` activity and creates `WON`/`LOST`
  notifications. A periodic sweep closes any LIVE auction whose deadline has
  passed, so a lost delayed job cannot leave an auction open.
- **Redis** — short-TTL auction snapshots, idempotency results, atomic Lua
  rate limiting (12 bids/user/auction/minute), watcher sets, BullMQ backend,
  and `@socket.io/redis-adapter` pub/sub for multi-instance fan-out.
- **Events** — after commit the server emits `bid:placed`,
  `auction:extended`, `auction:ended`, `auction:created`, `presence:update` and
  `notification:new` to the contract's rooms. Socket.IO reads the JWT from the
  `flashbid_session` cookie during handshake and joins authenticated users to
  `user:<id>`.
- **Errors** — Zod validation and all domain failures go through one envelope:
  `{ error: { code, message, details, auction } }`.

## Verification performed

- `npm install`, `npx prisma generate`, `npx prisma migrate dev --name init`,
  `npm run db:seed` — all succeeded.
- `npm run build` — clean `tsc --noEmit`.
- `npm test` — 2/2 passing (idempotent replay, stale version with current
  auction in the error body).
- Curl smoke test — register, login, `/auth/me`, create auction, place bid,
  replay duplicate, stale-version rejection — all matched the contract.
- Anti-snipe check — a bid inside the threshold extended `endsAt` by 30s and
  returned `extended: true`.
- Close-worker check — forced-close auction ended with exactly one winner,
  one `AUCTION_ENDED` activity, one `WON` notification, and a repeated close
  was a no-op.
- `npm run load:test` — passed all assertions: exactly one WINNING bid, no
  duplicate bid ids, version delta equals accepted bids, no bids after ENDED,
  and the ENDED auction rejected a fresh bid.
