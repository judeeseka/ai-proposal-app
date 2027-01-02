import { Card } from "@/components/common/card";
import type { Performance } from "../types";
import { formatDuration } from "../utils";
import { WeeklyChart } from "./weekly-chart";

/** Answers what is asked of the app: is it quick, and do clients say yes? */
export function PerformanceCard({ performance }: { performance: Performance }) {
  const { accepted, answered, submitSeconds, approvalSeconds, weeks } = performance;
  const measures = [
    {
      label: "Acceptance rate",
      value: answered === 0 ? null : `${Math.round((accepted / answered) * 100)}%`,
      caption: answered === 0 ? "No client has answered yet" : `${accepted} of ${answered} client answers`,
    },
    {
      label: "Time to submit",
      value: submitSeconds === null ? null : formatDuration(submitSeconds),
      caption: "Median, from creating a proposal to first submitting it",
    },
    {
      label: "Approval time",
      value: approvalSeconds === null ? null : formatDuration(approvalSeconds),
      caption: "Median, from submission to decision",
    },
  ];

  return (
    <Card title="Last 12 weeks" description="This week is included, so its numbers can still grow.">
      <dl className="grid gap-4 sm:grid-cols-3">
        {measures.map(({ label, value, caption }) => (
          <div key={label} className="grid content-start gap-1">
            <dt className="text-xs text-ink-muted">{label}</dt>
            <dd className="text-[22px] leading-7 font-bold">
              {value ?? (
                <>
                  <span aria-hidden>—</span>
                  <span className="sr-only">Nothing to measure yet</span>
                </>
              )}
            </dd>
            <dd className="text-[11px] text-ink-muted">{caption}</dd>
          </div>
        ))}
      </dl>
      <WeeklyChart weeks={weeks} />
    </Card>
  );
}
