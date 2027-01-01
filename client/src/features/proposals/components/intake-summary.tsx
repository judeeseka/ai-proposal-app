import { Card } from "@/components/common/card";
import { formatCalendarDay } from "@/lib/format-date";
import type { Intake } from "../types";
import { intakeFields } from "../utils";

/** The intake for people who can view a proposal but not change it. */
export function IntakeSummary({ intake }: { intake: Intake }) {
  return (
    <Card title="Intake">
      <dl className="grid gap-3">
        <div>
          <dt className="text-xs text-ink-muted">Salesperson name</dt>
          <dd className="wrap-anywhere">{intake.salespersonName ?? "—"}</dd>
        </div>
        {intakeFields.map(({ name, label, type }) => {
          const value = intake[name];
          return (
            <div key={name}>
              <dt className="text-xs text-ink-muted">{label}</dt>
              <dd className="wrap-anywhere whitespace-pre-line">
                {value ? (type === "date" ? formatCalendarDay(value) : value) : "—"}
              </dd>
            </div>
          );
        })}
      </dl>
    </Card>
  );
}
