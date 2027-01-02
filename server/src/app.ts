import cookieParser from "cookie-parser";
import express from "express";
import helmet from "helmet";
import { getHealth } from "./controllers/health-controller.js";
import { requireApiKey } from "./middlewares/api-key-middleware.js";
import { errorMiddleware, unknownRoute } from "./middlewares/error-middleware.js";
import { requireOrigin } from "./middlewares/origin-middleware.js";
import { activityRoutes } from "./routes/activity-routes.js";
import { approvalRoutes } from "./routes/approval-routes.js";
import { authRoutes } from "./routes/auth-routes.js";
import { clientReviewRoutes } from "./routes/client-review-routes.js";
import { overviewRoutes } from "./routes/overview-routes.js";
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
app.use(cookieParser());

// Reads its own, larger bodies after checking the session.
app.use("/api/proposals", proposalRoutes);

app.use(express.json({ limit: "100kb" }));
app.use("/api/auth", authRoutes);
app.use("/api/users", userRoutes);
app.use("/api/approvals", approvalRoutes);
app.use("/api/activity", activityRoutes);
app.use("/api/overview", overviewRoutes);
app.use("/api/client-review", clientReviewRoutes);

app.use(unknownRoute);
app.use(errorMiddleware);
