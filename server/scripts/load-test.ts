import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

const API_URL = (process.env.API_URL ?? "http://localhost:4000/api").replace(
  /\/$/,
  "",
);
const BIDDER_COUNT = 100;
const PASSWORD = "password123";
const MAX_ATTEMPTS = 10;

type AuctionDetail = {
  id: string;
  title: string;
  status: string;
  endsAt: string;
  currentPrice: number;
  minIncrement: number;
  version: number;
};

type BidDTO = {
  id: string;
  auctionId: string;
  amount: number;
  status: "WINNING" | "OUTBID";
  createdAt: string;
};

type BidResult = {
  bid: BidDTO;
  auction: AuctionDetail;
  duplicate: boolean;
  extended: boolean;
};

type ErrorBody = {
  error: {
    code: string;
    message: string;
    details: Record<string, unknown>;
    auction: AuctionDetail | null;
  };
};

type HttpResponse<T> = { status: number; body: T };

async function request<T>(
  path: string,
  init: RequestInit = {},
): Promise<HttpResponse<T>> {
  const response = await fetch(`${API_URL}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init.headers ?? {}),
    },
  });
  const text = await response.text();
  const body = (text ? JSON.parse(text) : {}) as T;
  return { status: response.status, body };
}

function sessionCookie(response: Response): string {
  const raw = response.headers.get("set-cookie") ?? "";
  const match = raw.match(/flashbid_session=([^;]+)/);
  if (!match?.[1]) throw new Error("Login response did not set a session cookie");
  return match[1];
}

async function login(email: string): Promise<string> {
  const response = await fetch(`${API_URL}/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password: PASSWORD }),
  });
  if (!response.ok) {
    throw new Error(`Login failed for ${email}: ${response.status}`);
  }
  return sessionCookie(response);
}

async function getAuction(id: string): Promise<AuctionDetail> {
  const { status, body } = await request<{ auction: AuctionDetail }>(
    `/auctions/${id}`,
  );
  if (status !== 200) throw new Error(`Failed to load auction: ${status}`);
  return body.auction;
}

async function findAuction(): Promise<AuctionDetail> {
  const { body } = await request<{
    items: AuctionDetail[];
  }>("/auctions?status=LIVE&q=Load%20Test&limit=100");
  const auction =
    body.items.find((item) => item.title.includes("Load Test")) ?? body.items[0];
  if (!auction) {
    throw new Error(
      "No live auction found. Run `npm run db:seed` first, then start the server.",
    );
  }
  return auction;
}

async function postBid(
  cookie: string,
  auctionId: string,
  amount: number,
  key: string,
  expectedVersion?: number,
): Promise<HttpResponse<BidResult | ErrorBody>> {
  return request<BidResult | ErrorBody>(
    `/auctions/${auctionId}/bids`,
    {
      method: "POST",
      headers: {
        Cookie: `flashbid_session=${cookie}`,
        "Idempotency-Key": key,
      },
      body: JSON.stringify({
        amount,
        ...(expectedVersion !== undefined ? { expectedVersion } : {}),
      }),
    },
  );
}

function isBidResult(body: BidResult | ErrorBody): body is BidResult {
  return "bid" in body;
}

function errorCode(body: BidResult | ErrorBody): string | null {
  return isBidResult(body) ? null : body.error.code;
}

function describeUnexpected(body: BidResult | ErrorBody): string {
  if (isBidResult(body)) return "unexpected-success-shape";
  return `${body.error.code}: ${body.error.message}`;
}

async function fetchAllBids(auctionId: string): Promise<BidDTO[]> {
  const items: BidDTO[] = [];
  let cursor: string | null = null;
  do {
    const query: string = cursor
      ? `?limit=100&cursor=${encodeURIComponent(cursor)}`
      : "?limit=100";
    const response: HttpResponse<{
      items: BidDTO[];
      nextCursor: string | null;
    }> = await request(`/auctions/${auctionId}/bids${query}`);
    const { status, body } = response;
    if (status !== 200) throw new Error(`Failed to list bids: ${status}`);
    items.push(...body.items);
    cursor = body.nextCursor;
  } while (cursor);
  return items;
}

async function main(): Promise<void> {
  console.log(`[load] Connecting to ${API_URL}`);
  const auction = await findAuction();
  const initialVersion = auction.version;
  const minIncrement = auction.minIncrement;

  const sessions = await Promise.all(
    Array.from({ length: BIDDER_COUNT }, (_, index) => {
      const number = String(index + 1).padStart(3, "0");
      return login(`bidder${number}@flashbid.dev`);
    }),
  );
  console.log(`[load] Logged in ${sessions.length} bidders`);

  const setupKey = randomUUID();
  const setupAmount = auction.currentPrice + minIncrement;
  const setup = await postBid(
    sessions[0] ?? "",
    auction.id,
    setupAmount,
    setupKey,
  );
  if (setup.status !== 201 || !isBidResult(setup.body) || setup.body.duplicate) {
    throw new Error(
      `Setup bid failed: ${setup.status} ${JSON.stringify(setup.body)}`,
    );
  }

  let accepted = 1;
  let duplicates = 0;
  let stale = 0;
  let tooLow = 0;
  let exhausted = 0;
  let unexpected = 0;
  const unexpectedCodes: Record<string, number> = {};
  const recordUnexpected = (body: BidResult | ErrorBody): void => {
    unexpected++;
    const key = describeUnexpected(body);
    unexpectedCodes[key] = (unexpectedCodes[key] ?? 0) + 1;
  };
  const state: {
    replayTarget: { cookie: string; amount: number; key: string } | null;
  } = { replayTarget: null };

  // Distinct ladders keep all 100 bidders under their credit limit while still
  // racing for the same auction row lock. The retry loop covers out-of-order
  // processing (a lower ladder can arrive after a higher one has won).
  const normalAmount = setupAmount + minIncrement * 100;
  const duplicateAmount = normalAmount + minIncrement * 200;

  const outcomes = await Promise.all(
    sessions.map(async (cookie, index) => {
      // Two deliberate stale-version attempts.
      if (index === 9 || index === 10) {
        const result = await postBid(
          cookie,
          auction.id,
          normalAmount,
          randomUUID(),
          initialVersion,
        );
        if (errorCode(result.body) === "STALE_STATE") stale++;
        else recordUnexpected(result.body);
        return;
      }

      // Two deliberate same-user/same-key races.
      if (index === 4 || index === 5) {
        const key = randomUUID();
        const [first, second] = await Promise.all([
          postBid(cookie, auction.id, duplicateAmount, key),
          postBid(cookie, auction.id, duplicateAmount, key),
        ]);
        for (const result of [first, second]) {
          if (result.status === 201 && isBidResult(result.body)) {
            if (result.body.duplicate) duplicates++;
            else {
              accepted++;
              state.replayTarget = { cookie, amount: duplicateAmount, key };
            }
          } else if (errorCode(result.body) === "BID_TOO_LOW") {
            exhausted++;
          } else {
            recordUnexpected(result.body);
          }
        }
        return;
      }

      let amount = normalAmount + index * minIncrement;
      let lastResult: HttpResponse<BidResult | ErrorBody> | null = null;
      for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
        const key = randomUUID();
        const result = await postBid(cookie, auction.id, amount, key);
        lastResult = result;
        if (result.status === 201 && isBidResult(result.body)) {
          if (result.body.duplicate) {
            duplicates++;
          } else {
            accepted++;
            state.replayTarget ??= { cookie, amount, key };
          }
          return;
        }
        if (
          result.status === 409 &&
          errorCode(result.body) === "BID_TOO_LOW"
        ) {
          tooLow++;
          const current = isBidResult(result.body)
            ? null
            : result.body.error.auction;
          amount = (current?.currentPrice ?? amount) + minIncrement;
          continue;
        }
        return;
      }
      if (lastResult && errorCode(lastResult.body) === "BID_TOO_LOW") {
        exhausted++;
      } else if (lastResult) {
        recordUnexpected(lastResult.body);
      }
    }),
  );
  void outcomes;

  // Sequential replay of a key that definitely succeeded: must be a duplicate.
  if (state.replayTarget) {
    const replay = await postBid(
      state.replayTarget.cookie,
      auction.id,
      state.replayTarget.amount,
      state.replayTarget.key,
    );
    if (
      replay.status === 201 &&
      isBidResult(replay.body) &&
      replay.body.duplicate
    ) {
      duplicates++;
    } else {
      recordUnexpected(replay.body);
    }
  }

  // A separate guard: the seeded ENDED auction must reject every new bid.
  const endedResponse = await request<{ items: AuctionDetail[] }>(
    "/auctions?status=ENDED&limit=10",
  );
  const ended = endedResponse.body.items[0];
  if (ended) {
    const beforeCount = (await fetchAllBids(ended.id)).length;
    const rejected = await postBid(
      sessions[50] ?? "",
      ended.id,
      ended.currentPrice + ended.minIncrement,
      randomUUID(),
    );
    assert.equal(
      errorCode(rejected.body),
      "AUCTION_ENDED",
      "ended auction rejects new bids",
    );
    const afterCount = (await fetchAllBids(ended.id)).length;
    assert.equal(afterCount, beforeCount, "no bid inserted after ENDED");
    console.log("  ✓ ended auction rejects new bids");
  }

  const after = await getAuction(auction.id);
  const bids = await fetchAllBids(auction.id);
  const winning = bids.filter((bid) => bid.status === "WINNING");
  const uniqueIds = new Set(bids.map((bid) => bid.id));
  const afterEnd = bids.filter(
    (bid) => Date.parse(bid.createdAt) > Date.parse(after.endsAt),
  );

  console.log("[load] Assertions:");
  assert.equal(winning.length, 1, "exactly one WINNING bid");
  assert.equal(uniqueIds.size, bids.length, "no duplicate bid ids");
  assert.equal(
    after.version - initialVersion,
    accepted,
    "version equals initial version + accepted bids",
  );
  assert.equal(afterEnd.length, 0, "no bids after ENDED");
  assert.equal(after.status, "LIVE", "load auction stays live");

  console.log(`  ✓ winning bids: ${winning.length}`);
  console.log(`  ✓ unique bid ids: ${uniqueIds.size}/${bids.length}`);
  console.log(
    `  ✓ version delta: ${after.version - initialVersion} (accepted ${accepted})`,
  );
  console.log(`  ✓ bids after end: ${afterEnd.length}`);
  console.log(
    `[load] Done. accepted=${accepted} duplicates=${duplicates} stale=${stale} tooLowRetries=${tooLow} exhausted=${exhausted} unexpected=${unexpected}`,
  );
  if (unexpected > 0) {
    console.log(`[load] Unexpected codes: ${JSON.stringify(unexpectedCodes)}`);
  }
  if (unexpected > 0) {
    console.warn(
      "[load] Some non-winning attempts ended in other error codes; consistency assertions still passed.",
    );
  }
}

main().catch((error: unknown) => {
  console.error("[load] FAILED:", error);
  process.exitCode = 1;
});
