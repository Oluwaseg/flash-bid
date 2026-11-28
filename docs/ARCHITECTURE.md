# FlashBid architecture

## Request path for a bid

```
Buyer -> POST /api/auctions/:id/bids { amount, expectedVersion, Idempotency-Key }
          |
          v
   Express route (Zod validation, auth, rate limit via Redis Lua)
          |
          v
   Redis idem cache hit? --------yes--> return cached result { duplicate: true }
          | no
          v
   Prisma interactive transaction
     BEGIN
       SELECT * FROM "Auction" WHERE id = $1 FOR UPDATE   <-- serialization point
       read idempotency row (unique bidderId + key)
       validate status LIVE, endsAt > now, amount >= currentPrice + minIncrement
       validate expectedVersion === auction.version (if supplied)
       validate the bidder's simulated credit balance covers the bid amount
       INSERT Bid (sequence = auction.bidCount + 1, status WINNING)
       UPDATE previous WINNING bid -> OUTBID
       UPDATE auction: currentPrice, leaderId, bidCount+1, version+1,
              endsAt = now + extensionSeconds if inside anti-snipe window
       INSERT Activity(BID_PLACED[, AUCTION_EXTENDED])
       INSERT Notification(OUTBID) for the previous leader
     COMMIT
          |
          +-- invalidate Redis auction cache, set idem cache
          +-- reschedule BullMQ close job if endsAt moved
          +-- Socket.IO emit to auction room + user rooms
```

A duplicate request that races past the cache check hits the unique index, catches `P2002`, reads the original bid and returns it. No second bid is ever inserted.

## Closing path

```
BullMQ delayed job close:auction:<id> (or 10s safety sweep)
  -> transaction: SELECT ... FOR UPDATE
  -> if status=LIVE and now >= endsAt:
       status=ENDED, winnerId=leaderId, closeJobId=null
       Activity(AUCTION_ENDED), Notification(WON/LOST)
     else: re-schedule for the remaining time
  -> emit auction:ended to the auction room
```

Because bids and closes take the same row lock, a close can never interleave with a bid that is already being committed: the loser of the lock race sees the other's committed state and re-validates it.

## State

- **PostgreSQL** is the source of truth: users, auctions, bids, activity, notifications.
- **Redis** is disposable coordination state: idempotency cache, auction snapshot cache, rate-limit counters, watcher sets, BullMQ queue, Socket.IO adapter fanout.
- **Socket.IO** is delivery only. A dropped event never loses data: clients can re-fetch bids/activity/auction state from HTTP.

## Auction state machine

```
DRAFT-like creation (LIVE with startsAt) -> LIVE -> ENDED
                                     \-> CANCELLED (reserved)
```

Anti-sniping: a bid inside the last `extensionThresholdSeconds` moves `endsAt` to `now + extensionSeconds`. The extension is part of the same transaction as the bid, and the close job is rescheduled after commit.

## Redis keys

| Key | Type | Purpose |
| --- | --- | --- |
| `auction:<id>` | string (JSON, short TTL) | Auction snapshot cache |
| `idem:<userId>:<key>` | string (JSON, short TTL) | Idempotent bid replay short-circuit |
| `ratelimit:bid:<userId>:<auctionId>` | string (counter, 60s TTL) | 12 bids/user/auction/minute |
| `watchers:<auctionId>` | set | Live watcher count |
| `bull:close-auction:*` | BullMQ | Delayed close jobs |

## Failure handling

- Lost close job -> safety sweep closes expired auctions.
- Redis outage -> transactional path still correct (cache/rate-limit fail open); fanout may be degraded.
- Client disconnect -> HTTP state remains authoritative; reconnect re-fetches via TanStack Query.
- Two identical requests -> unique constraint returns the original bid.
- Two different bids at the same time -> row lock serializes them; second re-validates against the new price/version.
