import { Check } from "lucide-react";
import { Button } from "@/components/ui/button";

type Props = { about: string; disabled: boolean; onCheck: () => void };

/** For a warning the salesperson has looked at and has nothing to change for (FR-14). */
export function CheckButton({ about, disabled, onCheck }: Props) {
  return (
    <Button
      type="button"
      variant="secondary"
      className="mt-2"
      disabled={disabled}
      aria-label={`Mark as checked: ${about}`}
      onClick={onCheck}
    >
      <Check aria-hidden />
      Mark as checked
    </Button>
  );
}
