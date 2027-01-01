import { useId } from "react";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { Approver } from "../types";

type Props = { approvers: Approver[]; value: string; onChange: (id: string) => void };

export function ApproverSelect({ approvers, value, onChange }: Props) {
  const id = useId();
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={id}>Approver</Label>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger id={id}>
          <SelectValue placeholder="Choose an approver" />
        </SelectTrigger>
        <SelectContent>
          {approvers.map((approver) => (
            <SelectItem key={approver.id} value={approver.id}>
              {approver.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
