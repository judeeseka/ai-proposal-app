"use client";

import { useQuery } from "@tanstack/react-query";
import { ChevronDown } from "lucide-react";
import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { handleApiError } from "@/lib/handle-api-error";
import { cn } from "@/lib/utils";
import { materialQueries } from "../api/queries/proposals";
import type { Material } from "../types";

type Props = { proposalId: string; item: Material; name: string };

function FullText({ proposalId, item, name }: Props) {
  const { data, error, isFetching, refetch } = useQuery(materialQueries.text(proposalId, item.id));
  if (data !== undefined) {
    return (
      // Focusable, so the keyboard can scroll it.
      <div
        role="region"
        aria-label={`Full text of ${name}`}
        tabIndex={0}
        className="max-h-96 overflow-y-auto rounded-control border border-line p-3 text-[13px] wrap-anywhere whitespace-pre-wrap"
      >
        {data}
      </div>
    );
  }
  if (error && !isFetching) {
    return (
      <div role="alert" className="grid gap-2 text-[13px] text-danger">
        <p>{handleApiError(error).message}</p>
        <Button variant="secondary" className="justify-self-start" onClick={() => refetch()}>
          Try again
        </Button>
      </div>
    );
  }
  return (
    <div role="status">
      <span className="sr-only">Loading the full text…</span>
      <Skeleton className="h-24" />
    </div>
  );
}

/** A short preview that opens to all of the text, for the owner and approvers. */
export function MaterialText({ proposalId, item, name }: Props) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const size = <span className="text-xs text-ink-muted">{item.characters.toLocaleString("en")} characters</span>;

  if (item.characters <= item.preview.length) {
    return (
      <>
        <p className="text-[13px] wrap-anywhere whitespace-pre-wrap text-ink-muted">{item.preview}</p>
        {size}
      </>
    );
  }
  return (
    <>
      <div id={id}>
        {open ? (
          <FullText proposalId={proposalId} item={item} name={name} />
        ) : (
          <p className="line-clamp-2 text-[13px] wrap-anywhere text-ink-muted">{item.preview}…</p>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-expanded={open}
          aria-controls={id}
          aria-label={`Full text of ${name}`}
          title={open ? "Show less" : "Show the full text"}
          onClick={() => setOpen(!open)}
        >
          <ChevronDown aria-hidden className={cn("transition-transform", open && "rotate-180")} />
        </Button>
        {size}
      </div>
    </>
  );
}
