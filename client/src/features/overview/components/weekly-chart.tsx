import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatShortDay } from "@/lib/format-date";
import { cn } from "@/lib/utils";
import type { Week } from "../types";
import { axisTop } from "../utils";

/** Told apart without relying on colour vision: this pair was checked, and the table has every number. */
const series = [
  { key: "created", label: "Created", fill: "bg-info" },
  { key: "accepted", label: "Accepted", fill: "bg-accent" },
] as const;

const LABEL_EVERY = 3;

export function WeeklyChart({ weeks }: { weeks: Week[] }) {
  const top = axisTop(Math.max(...weeks.flatMap(({ created, accepted }) => [created, accepted])));
  return (
    <div className="grid min-w-0 gap-3 border-t border-line pt-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-medium">Proposals per week</h3>
        <ul aria-hidden className="flex gap-4 text-xs text-ink-muted">
          {series.map(({ key, label, fill }) => (
            <li key={key} className="flex items-center gap-1.5">
              <span className={cn("size-2.5 rounded-[3px]", fill)} />
              {label}
            </li>
          ))}
        </ul>
      </div>
      {/* The table below says the same to screen readers and keyboards. */}
      <div aria-hidden className="grid grid-cols-[auto_1fr] gap-x-2 text-[11px] text-ink-muted tabular-nums">
        <div className="flex h-40 flex-col justify-between text-right">
          {[top, top / 2, 0].map((tick) => (
            <span key={tick} className="h-0 leading-0">
              {tick}
            </span>
          ))}
        </div>
        <div className="relative h-40">
          {["top-0", "top-1/2", "top-full"].map((line) => (
            <div key={line} className={cn("absolute inset-x-0 border-t border-line", line)} />
          ))}
          <div className="absolute inset-0 flex">
            {weeks.map((week, index) => (
              <WeekBars key={week.week} week={week} top={top} nearEnd={index >= weeks.length / 2} />
            ))}
          </div>
        </div>
        <div className="col-start-2 mt-2 flex">
          {weeks.map(({ week }, index) => (
            <span key={week} className="flex h-4 w-0 flex-1 justify-center whitespace-nowrap">
              {index % LABEL_EVERY === 0 && formatShortDay(week)}
            </span>
          ))}
        </div>
      </div>
      <details className="text-[13px]">
        <summary className="w-fit cursor-pointer text-ink-muted hover:text-ink">Show as a table</summary>
        <Table className="mt-2">
          <TableHeader>
            <TableRow>
              <TableHead className="px-2">Week of</TableHead>
              {series.map(({ key, label }) => (
                <TableHead key={key} className="px-2 text-right">
                  {label}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {weeks.map((week) => (
              <TableRow key={week.week}>
                <TableCell className="h-9 px-2">{formatShortDay(week.week)}</TableCell>
                {series.map(({ key }) => (
                  <TableCell key={key} className="h-9 px-2 text-right">
                    {week[key]}
                  </TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </details>
    </div>
  );
}

/** The whole column answers the pointer, because the bars themselves can be tiny. */
function WeekBars({ week, top, nearEnd }: { week: Week; top: number; nearEnd: boolean }) {
  return (
    <div className="group relative flex h-full flex-1 items-end justify-center gap-0.5 px-0.5 hover:bg-muted-surface/60">
      {series.map(({ key, fill }) => (
        <div
          key={key}
          className={cn("w-full max-w-4 rounded-t-[4px]", fill)}
          style={{ height: `${(week[key] / top) * 100}%` }}
        />
      ))}
      <div
        className={cn(
          "pointer-events-none absolute top-0 z-10 hidden rounded-control border border-line bg-surface px-3 py-2 whitespace-nowrap shadow-md group-hover:block",
          nearEnd ? "right-full mr-1" : "left-full ml-1",
        )}
      >
        <p>Week of {formatShortDay(week.week)}</p>
        {series.map(({ key, label, fill }) => (
          <p key={key} className="flex items-center gap-1.5">
            <span className={cn("h-0.5 w-3", fill)} />
            <span className="font-semibold text-ink">{week[key]}</span>
            {label}
          </p>
        ))}
      </div>
    </div>
  );
}
