import "dotenv/config";

function required(name: string, fallback?: string): string {
  const value = process.env[name] ?? fallback;
  if (value === undefined || value === "") {
    throw new Error(`Missing required environment variable ${name}`);
  }
  return value;
}

const nodeEnv = required("NODE_ENV", "development");
const configuredOrigins = required("CLIENT_ORIGIN", "http://localhost:3000")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

// Local dev commonly has several frontends on 3000/3001; production uses only
// the explicitly configured origins.
const clientOrigins =
  nodeEnv === "development"
    ? Array.from(
        new Set([
          ...configuredOrigins,
          "http://localhost:3000",
          "http://localhost:3001",
        ]),
      )
    : configuredOrigins;

export const config = {
  port: Number(required("PORT", "4000")),
  databaseUrl: required("DATABASE_URL"),
  redisUrl: required("REDIS_URL", "redis://127.0.0.1:6379"),
  jwtSecret: required("JWT_SECRET"),
  clientOrigins,
  nodeEnv,
  cookieName: "flashbid_session",
  jwtTtlSeconds: 60 * 60 * 24 * 7,
  bidRateLimit: 12,
  bidRateWindowSeconds: 60,
  auctionCacheTtlSeconds: 5,
  idempotencyTtlSeconds: 60 * 10,
  closeSweepIntervalMs: 60_000,
} as const;

export type Config = typeof config;
