import cookieParser from "cookie-parser";
import express from "express";
import helmet from "helmet";
import { getHealth } from "./controllers/health-controller.js";
import { requireApiKey } from "./middlewares/api-key-middleware.js";
import { errorMiddleware, unknownRoute } from "./middlewares/error-middleware.js";
import { requireOrigin } from "./middlewares/origin-middleware.js";
import { authRoutes } from "./routes/auth-routes.js";
import { proposalRoutes } from "./routes/proposal-routes.js";
import { userRoutes } from "./routes/user-routes.js";

export const app = express();

app.use(helmet());
app.use("/api", (_req, res, next) => {
  res.set("Cache-Control", "no-store");
  next();
});
// Outside the key check so the host can probe it.
app.get("/api/health", getHealth);

app.use(requireApiKey);
app.use(requireOrigin);
app.use(express.json({ limit: "100kb" }));
app.use(cookieParser());

app.use("/api/auth", authRoutes);
app.use("/api/users", userRoutes);
app.use("/api/proposals", proposalRoutes);

app.use(unknownRoute);
app.use(errorMiddleware);
