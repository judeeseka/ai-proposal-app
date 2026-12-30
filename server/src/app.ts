import cookieParser from "cookie-parser";
import { sql } from "drizzle-orm";
import express from "express";
import helmet from "helmet";
import type { Config } from "./config.js";
import type { Db } from "./db/client.js";
import { requireRole, requireUser, sessionCookie } from "./middleware/auth.js";
import { errorHandler, unknownRoute } from "./middleware/errors.js";
import { requireOrigin } from "./middleware/origin.js";
import { authRoutes } from "./modules/auth/routes.js";
import type { Mailer } from "./modules/email/mailer.js";
import { proposalRoutes } from "./modules/proposals/routes.js";
import { userRoutes } from "./modules/users/routes.js";

type Deps = {
  db: Db;
  mailer: Mailer;
  config: Pick<Config, "APP_URL" | "NODE_ENV" | "TRUST_PROXY_HOPS">;
};

export function createApp({ db, mailer, config }: Deps) {
  const app = express();
  const cookie = sessionCookie(config.NODE_ENV === "production");
  const signedIn = requireUser(db, cookie.name);

  app.set("trust proxy", config.TRUST_PROXY_HOPS);
  app.use(helmet());
  app.use("/api", (_req, res, next) => {
    res.set("Cache-Control", "no-store");
    next();
  });
  app.use(requireOrigin(config.APP_URL));
  app.use(express.json({ limit: "100kb" }));
  app.use(cookieParser());

  app.get("/api/health", async (_req, res) => {
    await db.execute(sql`select 1`);
    res.json({ status: "ok" });
  });
  app.use("/api/auth", authRoutes(db, cookie, signedIn));
  app.use(
    "/api/users",
    signedIn,
    requireRole("approver"),
    userRoutes({ db, mailer, appUrl: config.APP_URL }),
  );
  app.use("/api/proposals", signedIn, proposalRoutes(db));

  app.use(unknownRoute);
  app.use(errorHandler);
  return app;
}
