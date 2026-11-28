# FlashBid

A real-time auction engine built to make concurrency visible. Sellers create auctions, buyers bid live over WebSockets, and the system keeps a single authoritative highest bid even when a hundred people bid at the same instant.

## Repository layout

| Path | What it is |
| --- | --- |
| `client/` | Next.js 16 App Router UI (TanStack Query, axios, Zustand, Socket.IO) |
| `server/` | Express + Socket.IO API, Prisma/PostgreSQL persistence, Redis, BullMQ workers |
| `docs/API.md` | HTTP + Socket.IO contract shared by both apps |
| `scripts/dev-services.sh` | Starts local PostgreSQL and Redis (no Docker) |

## Quick start

```bash
# 1. Local Postgres (port 55432) and Redis (port 6379)
./scripts/dev-services.sh

# 2. Backend: install, migrate, seed, start
cd server
npm install
npx prisma migrate deploy
npm run db:seed
npm run dev            # http://localhost:4000

# 3. Frontend (in another terminal)
cd client
npm install
npm run dev            # http://localhost:3000 (or: npm run dev -- -p 3001)
```

Demo login: `alice@flashbid.dev` / `password123` (also bob, carol, dave, erin). Each account starts with 10,000 simulated credits. `bidder001@flashbid.dev` … `bidder100@flashbid.dev` are used by the load test with the same password.

The API accepts both `http://localhost:3000` and `http://localhost:3001` as development origins; set `CLIENT_ORIGIN` (comma-separated) for deployment. The UI defaults to a dark trading-desk theme, follows your system preference until you choose otherwise, and persists the toggle in `localStorage`.

## What the engine guarantees

1. **One highest bidder.** Every bid runs inside a database transaction that takes a `SELECT … FOR UPDATE` lock on the auction row. Bids for the same auction are serialized at the database, so two winners are impossible.
2. **No stale overwrite.** Clients send the `version` of the auction state they last saw. If it no longer matches the committed version, the bid is rejected with `409 STALE_STATE` together with fresh state to retry against.
3. **No close/bid race.** The closing worker takes the same auction row lock and re-checks `endsAt` under that lock. A delayed BullMQ job closes the auction, with a periodic sweep as a safety net. Anti-sniping extends `endsAt` and reschedules the close job atomically with the winning bid.
4. **No duplicate bids.** `(bidderId, idempotencyKey)` is unique in PostgreSQL. Replaying a key returns the original bid (`duplicate: true`), including when two identical requests race and one hits the unique-constraint violation. A short-lived Redis cache short-circuits most replays.
5. **Live delivery.** After commit, Socket.IO events fan out through the Redis adapter to `auction:<id>`, `user:<id>` and `auctions:feed` rooms. Outbid users get a persisted notification and a real-time toast.

Redis additionally provides short-TTL auction snapshots, per-user/per-auction rate limiting (atomic Lua `INCR` + `EXPIRE`), watcher sets, and the BullMQ backend.

## Verification

```bash
cd server
npm run build
npm run load:test      # 100 simultaneous bidders + duplicate/stale attempts
```

The load test asserts exactly one `WINNING` bid, no duplicate bid IDs, a consistent auction version, and no accepted bids after the auction is `ENDED`.
