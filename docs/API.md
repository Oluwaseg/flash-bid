# FlashBid API contract (v1)

All HTTP endpoints are prefixed with `/api`. JSON only. Money amounts are integer simulation credits.

## Error envelope

```json
{ "error": { "code": "BID_TOO_LOW", "message": "..." , "details": {}, "auction": null } }
```

Codes: `VALIDATION_ERROR`, `UNAUTHORIZED`, `FORBIDDEN`, `NOT_FOUND`, `CONFLICT`, `STALE_STATE`, `AUCTION_NOT_LIVE`, `AUCTION_ENDED`, `BID_TOO_LOW`, `INSUFFICIENT_CREDITS`, `RATE_LIMITED`, `SELF_BID`, `IDEMPOTENCY_CONFLICT`.

## Types

```ts
type User = { id: string; email: string; displayName: string; credits: number; createdAt: string };

type AuctionSummary = {
  id: string;
  title: string;
  imageUrl: string | null;
  startingPrice: number;
  currentPrice: number;
  minIncrement: number;
  startsAt: string;
  endsAt: string;
  status: "LIVE" | "ENDED" | "CANCELLED";
  bidCount: number;
  watcherCount: number;
  version: number;
  leader: { id: string; displayName: string } | null;
  seller: { id: string; displayName: string };
};

type AuctionDetail = AuctionSummary & {
  description: string;
  extensionThresholdSeconds: number;
  extensionSeconds: number;
  winner: { id: string; displayName: string } | null;
  createdAt: string;
};

type Bid = {
  id: string;
  auctionId: string;
  bidder: { id: string; displayName: string };
  amount: number;
  sequence: number;
  status: "WINNING" | "OUTBID";
  createdAt: string;
};

type ActivityEvent = {
  id: string;
  auctionId: string;
  type: "AUCTION_CREATED" | "BID_PLACED" | "AUCTION_EXTENDED" | "AUCTION_ENDED";
  payload: Record<string, unknown>;
  createdAt: string;
};

type Notification = {
  id: string;
  type: "OUTBID" | "WON" | "LOST" | "AUCTION_ENDED";
  title: string;
  body: string;
  auctionId: string;
  readAt: string | null;
  createdAt: string;
};
```

## Auth

Cookie `flashbid_session` (httpOnly, SameSite=Lax). CORS allows `http://localhost:3000` with credentials.

- `POST /auth/register` `{ email, password, displayName }` -> `{ user }` (201)
- `POST /auth/login` `{ email, password }` -> `{ user }`
- `POST /auth/logout` -> `{ ok: true }`
- `GET /auth/me` -> `{ user }` or 401

## Auctions

- `GET /auctions?status=LIVE|ENDED|ALL&q=&page=1&limit=12` -> `{ items: AuctionSummary[], total, page, limit }`
- `GET /auctions/:id` -> `{ auction: AuctionDetail }`
- `POST /auctions` -> `{ auction: AuctionDetail }` (201, auth required)
  body: `{ title, description, imageUrl?, startingPrice, minIncrement, durationSeconds, extensionThresholdSeconds?, extensionSeconds? }`
- `GET /auctions/:id/bids?cursor=&limit=20` -> `{ items: Bid[], nextCursor: string | null }`
- `GET /auctions/:id/activity?cursor=&limit=30` -> `{ items: ActivityEvent[], nextCursor: string | null }`
- `POST /auctions/:id/bids` -> `{ bid, auction: AuctionDetail, duplicate: boolean, extended: boolean }` (201)
  headers: `Idempotency-Key: <client-generated UUID>` (or body `idempotencyKey`)
  body: `{ amount: number, expectedVersion?: number }`
  - `expectedVersion` is the version from the last auction state the client saw. If supplied and different from the committed version, return `409 STALE_STATE` with the current `auction` in the error body.
  - Repeating the same Idempotency-Key for the same user returns the original result with `duplicate: true`, never a second bid.
- `GET /me/bids` -> `{ items: Array<Bid & { auction: AuctionSummary }> }`
- `GET /me/auctions` -> `{ items: AuctionSummary[] }`
- `GET /notifications?unreadOnly=false&limit=30` -> `{ items: Notification[], unreadCount }`
- `POST /notifications/read` `{ ids?: string[] }` (omit ids = mark all) -> `{ ok: true }`

## Socket.IO

Client connects to `http://localhost:4000` with `{ withCredentials: true }`; auth is read from the session cookie during handshake.

Client -> server:
- `auction:watch` `(auctionId: string, ack?)` -> ack `{ ok: true, watcherCount: number }`
- `auction:unwatch` `(auctionId: string, ack?)`

Server -> client:
- `bid:placed` `{ auctionId, bid, auction, watcherCount }`
- `auction:extended` `{ auctionId, endsAt, version }`
- `auction:ended` `{ auctionId, winner, finalPrice, version }`
- `auction:created` `{ auction }`
- `presence:update` `{ auctionId, watcherCount }`
- `notification:new` `{ notification }`

Rooms: `auction:<id>`, `user:<id>`, `auctions:feed`.

## Seeded demo accounts

`alice@flashbid.dev`, `bob@flashbid.dev`, `carol@flashbid.dev`, `dave@flashbid.dev`, `erin@flashbid.dev` — password `password123`, 10,000 credits each. 100 load-test accounts `bidder001@flashbid.dev` … `bidder100@flashbid.dev` with the same password.
