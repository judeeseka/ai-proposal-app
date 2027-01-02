"use client";

import { type KeyboardEvent, useState } from "react";
import { cn } from "@/lib/utils";
import type { Bar, Period } from "../types";
import { axisTop, periodViews } from "../utils";

/** This pair of colours was checked for colour blindness. */
const series = [
  { key: "created", label: "Created", fill: "bg-info" },
  { key: "accepted", label: "Accepted", fill: "bg-accent" },
] as const;

/** One stop for Tab, then the arrow keys move between bars. */
export function ProposalChart({ bars, period }: { bars: Bar[]; period: Period }) {
  const { name, tick, tickEvery } = periodViews[period];
  const [current, setCurrent] = useState(bars.length - 1);
  const top = axisTop(Math.max(...bars.flatMap(({ created, accepted }) => [created, accepted])));
  const title = period === "year" ? "Proposals per month" : "Proposals per day";

  const move = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    const next = event.currentTarget.children[current + (step ?? 0)];
    if (!step || !(next instanceof HTMLElement)) return;
    event.preventDefault();
    next.focus();
  };

  return (
    <div className="grid min-w-0 gap-3 border-t border-line pt-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-medium">{title}</h3>
        <ul aria-hidden className="flex gap-4 text-xs text-ink-muted">
          {series.map(({ key, label, fill }) => (
            <li key={key} className="flex items-center gap-1.5">
              <span className={cn("size-2.5 rounded-[3px]", fill)} />
              {label}
            </li>
          ))}
        </ul>
      </div>
      <div className="grid grid-cols-[auto_1fr] gap-x-2 text-[11px] text-ink-muted tabular-nums">
        <div aria-hidden className="flex h-40 flex-col justify-between text-right">
          {[top, top / 2, 0].map((value) => (
            <span key={value} className="h-0 leading-0">
              {value}
            </span>
          ))}
        </div>
        <div className="relative h-40">
          {["top-0", "top-1/2", "top-full"].map((line) => (
            <div key={line} className={cn("absolute inset-x-0 border-t border-line", line)} />
          ))}
          <div
            role="group"
            aria-label={`Proposals created and accepted per ${period === "year" ? "month" : "day"}`}
            className="absolute inset-0 flex"
            onKeyDown={move}
          >
            {bars.map((bar, index) => (
              <BarPair
                key={bar.start}
                bar={bar}
                name={name(bar.start)}
                top={top}
                dense={bars.length > 12}
                nearEnd={index >= bars.length / 2}
                tabIndex={index === current ? 0 : -1}
                onFocus={() => setCurrent(index)}
              />
            ))}
          </div>
        </div>
        <div aria-hidden className="col-start-2 mt-2 flex">
          {bars.map(({ start }, index) => (
            <span key={start} className="flex h-4 w-0 flex-1 justify-center whitespace-nowrap">
              {(bars.length - 1 - index) % tickEvery === 0 && tick(start)}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

type PairProps = {
  bar: Bar;
  name: string;
  top: number;
  dense: boolean;
  nearEnd: boolean;
  tabIndex: number;
  onFocus: () => void;
};

/** The whole column answers the pointer, because the bars themselves can be tiny. Tapping it focuses it. */
function BarPair({ bar, name, top, dense, nearEnd, tabIndex, onFocus }: PairProps) {
  return (
    <div
      role="img"
      aria-label={`${name}: ${bar.created} created, ${bar.accepted} accepted`}
      tabIndex={tabIndex}
      onFocus={onFocus}
      className={cn(
        "group relative flex h-full flex-1 items-end justify-center hover:bg-muted-surface/60 focus:bg-muted-surface/60",
        dense ? "gap-px px-px" : "gap-0.5 px-0.5",
      )}
    >
      {series.map(({ key, fill }) => (
        <div
          key={key}
          className={cn("w-full max-w-4", dense ? "rounded-t-[2px]" : "rounded-t-[4px]", fill)}
          style={{ height: `${(bar[key] / top) * 100}%` }}
        />
      ))}
      <div
        className={cn(
          "pointer-events-none absolute top-0 z-10 hidden rounded-control border border-line bg-surface px-3 py-2 whitespace-nowrap shadow-md group-hover:z-20 group-hover:block group-focus:block",
          nearEnd ? "right-full mr-1" : "left-full ml-1",
        )}
      >
        <p>{name}</p>
        {series.map(({ key, label, fill }) => (
          <p key={key} className="flex items-center gap-1.5">
            <span className={cn("h-0.5 w-3", fill)} />
            <span className="font-semibold text-ink">{bar[key]}</span>
            {label}
          </p>
        ))}
      </div>
    </div>
  );
}
