import axios, { AxiosError } from "axios";
import type {
  ActivityResponse,
  ApiErrorInfo,
  AuctionDetail,
  AuctionSummary,
  AuctionsResponse,
  BidsResponse,
  BidWithAuction,
  CreateAuctionInput,
  NotificationsResponse,
  PlaceBidInput,
  PlaceBidResponse,
  StatusFilter,
  User,
} from "./types";

export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api";

export const api = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
  timeout: 15_000,
  headers: { "Content-Type": "application/json" },
});

/** Normalized error carrying the API's typed error envelope. */
export class ApiRequestError extends Error {
  readonly code: string;
  readonly status: number | null;
  readonly details: Record<string, unknown>;
  readonly auction: AuctionDetail | null;

  constructor(info: ApiErrorInfo, status: number | null = null) {
    super(info.message || "Something went wrong. Please try again.");
    this.name = "ApiRequestError";
    this.code = info.code || "UNKNOWN_ERROR";
    this.status = status;
    this.details = info.details ?? {};
    this.auction = info.auction ?? null;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function toApiError(error: unknown): ApiRequestError {
  if (error instanceof ApiRequestError) return error;

  if (error instanceof AxiosError || axios.isAxiosError(error)) {
    const payload: unknown = error.response?.data;
    const envelope =
      isRecord(payload) && isRecord(payload.error) ? payload.error : null;

    if (envelope) {
      return new ApiRequestError(
        {
          code:
            typeof envelope.code === "string" ? envelope.code : "UNKNOWN_ERROR",
          message:
            typeof envelope.message === "string"
              ? envelope.message
              : error.message,
          details: isRecord(envelope.details) ? envelope.details : undefined,
          auction: isRecord(envelope.auction)
            ? (envelope.auction as unknown as AuctionDetail)
            : null,
        },
        error.response?.status ?? null,
      );
    }

    const dataMessage =
      isRecord(payload) && typeof payload.message === "string"
        ? payload.message
        : null;

    return new ApiRequestError(
      {
        code: error.code === "ECONNABORTED" ? "TIMEOUT" : "NETWORK_ERROR",
        message:
          dataMessage ??
          (error.response
            ? `Request failed (${error.response.status})`
            : "Cannot reach the auction server. Check your connection and try again."),
      },
      error.response?.status ?? null,
    );
  }

  return new ApiRequestError({
    code: "UNKNOWN_ERROR",
    message: error instanceof Error ? error.message : "Unexpected error",
  });
}

export const authApi = {
  async login(email: string, password: string): Promise<User> {
    const { data } = await api.post<{ user: User }>("/auth/login", {
      email,
      password,
    });
    return data.user;
  },
  async register(
    email: string,
    password: string,
    displayName: string,
  ): Promise<User> {
    const { data } = await api.post<{ user: User }>("/auth/register", {
      email,
      password,
      displayName,
    });
    return data.user;
  },
  async logout(): Promise<void> {
    await api.post("/auth/logout");
  },
  async me(): Promise<User> {
    const { data } = await api.get<{ user: User }>("/auth/me");
    return data.user;
  },
};

export const auctionsApi = {
  async list(params: {
    status: StatusFilter;
    q: string;
    page: number;
    limit: number;
  }): Promise<AuctionsResponse> {
    const { data } = await api.get<AuctionsResponse>("/auctions", { params });
    return data;
  },
  async get(id: string): Promise<AuctionDetail> {
    const { data } = await api.get<{ auction: AuctionDetail }>(
      `/auctions/${id}`,
    );
    return data.auction;
  },
  async create(input: CreateAuctionInput): Promise<AuctionDetail> {
    const { data } = await api.post<{ auction: AuctionDetail }>(
      "/auctions",
      input,
    );
    return data.auction;
  },
  async bids(id: string): Promise<BidsResponse> {
    const { data } = await api.get<BidsResponse>(`/auctions/${id}/bids`, {
      params: { limit: 20 },
    });
    return data;
  },
  async activity(id: string): Promise<ActivityResponse> {
    const { data } = await api.get<ActivityResponse>(
      `/auctions/${id}/activity`,
      {
        params: { limit: 30 },
      },
    );
    return data;
  },
  async placeBid(
    id: string,
    input: PlaceBidInput,
    idempotencyKey: string,
  ): Promise<PlaceBidResponse> {
    const { data } = await api.post<PlaceBidResponse>(
      `/auctions/${id}/bids`,
      input,
      {
        headers: { "Idempotency-Key": idempotencyKey },
      },
    );
    return data;
  },
};

export const meApi = {
  async bids(): Promise<BidWithAuction[]> {
    const { data } = await api.get<{ items: BidWithAuction[] }>("/me/bids");
    return data.items;
  },
  async auctions(): Promise<AuctionSummary[]> {
    const { data } = await api.get<{ items: AuctionSummary[] }>("/me/auctions");
    return data.items;
  },
};

export const notificationsApi = {
  async list(): Promise<NotificationsResponse> {
    const { data } = await api.get<NotificationsResponse>("/notifications", {
      params: { unreadOnly: false, limit: 30 },
    });
    return data;
  },
  async markRead(ids?: string[]): Promise<void> {
    await api.post("/notifications/read", ids ? { ids } : {});
  },
};
