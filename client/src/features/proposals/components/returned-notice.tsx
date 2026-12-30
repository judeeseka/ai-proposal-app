import { Notice } from "@/components/common/notice";
import type { Approval } from "../types";

/** Keeps the approver's request in view while the owner makes the changes. */
export function ReturnedNotice({ approval: { decidedBy, comment } }: { approval: Approval }) {
  return (
    <Notice>
      <p className="font-medium">{decidedBy} asked for changes</p>
      <p className="mt-1 whitespace-pre-line">{comment}</p>
    </Notice>
  );
}
