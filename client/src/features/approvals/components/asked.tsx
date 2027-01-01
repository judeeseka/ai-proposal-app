import { Chip } from "@/components/common/chip";
import type { PendingApproval } from "../types";

/** Who was asked to decide, so the others know when to leave it and when to step in. */
export function Asked({ approval: { askedName, askedYou } }: { approval: PendingApproval }) {
  if (askedYou) return <Chip tone="warning">You</Chip>;
  return <span className="wrap-anywhere">{askedName ?? "Anyone"}</span>;
}
