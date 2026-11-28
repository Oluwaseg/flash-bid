import { Router } from "express";
import { auctionsRouter } from "./auctions.js";
import { authRouter } from "./auth.js";
import { meRouter } from "./me.js";
import { notificationsRouter } from "./notifications.js";

export const apiRouter = Router();

apiRouter.get("/health", (_req, res) => {
  res.json({ ok: true, service: "flashbid" });
});
apiRouter.use("/auth", authRouter);
apiRouter.use("/auctions", auctionsRouter);
apiRouter.use("/me", meRouter);
apiRouter.use("/notifications", notificationsRouter);
