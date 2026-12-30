import { Router } from "express";
import { postClientDecision, postPdf, postView } from "../controllers/client-review-controller.js";
import { limitClientPdf, limitLinks } from "../middlewares/rate-limit-middleware.js";
import { validate } from "../middlewares/validate-middleware.js";
import { clientDecisionSchema, clientLinkSchema } from "../utils/validators.js";

/** For clients, who have no account. The token is in the body, so it never appears in an address or a log. */
export const clientReviewRoutes = Router();

clientReviewRoutes.use(limitLinks);
clientReviewRoutes.post("/view", validate(clientLinkSchema), postView);
clientReviewRoutes.post("/pdf", limitClientPdf, validate(clientLinkSchema), postPdf);
clientReviewRoutes.post("/decision", validate(clientDecisionSchema), postClientDecision);
