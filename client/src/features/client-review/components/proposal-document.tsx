import { Download } from "lucide-react";
import { DraftText } from "@/components/common/draft-text";
import { Button } from "@/components/ui/button";
import { formatCalendarDay } from "@/lib/format-date";
import { useDownloadPdf } from "../hooks/use-review-mutations";
import type { ProposalDocument as Document } from "../types";

type Props = { document: Document; token: string };

/** The final proposal, with the same content as the PDF (FR-19). */
export function ProposalDocument({ document: { title, companyName, preparedBy, dateOfCall, parts }, token }: Props) {
  const download = useDownloadPdf(token, companyName);
  return (
    <article className="grid min-w-0 gap-8 rounded-card border border-line bg-surface p-5 sm:p-8">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 wrap-anywhere">
          <h1 className="text-[28px] leading-[34px] font-bold">{title}</h1>
          <p className="mt-1 text-ink-muted">Prepared by {preparedBy}</p>
          {dateOfCall && <p className="text-ink-muted">Date: {formatCalendarDay(dateOfCall)}</p>}
        </div>
        <Button variant="secondary" disabled={download.isPending} onClick={() => download.mutate()}>
          <Download aria-hidden />
          {download.isPending ? "Preparing…" : "Download PDF"}
        </Button>
      </header>
      {parts.map((part) => (
        <section key={part.heading} className="grid gap-3">
          <h2 className="text-lg font-semibold">{part.heading}</h2>
          {part.texts.map(({ heading, content }, i) => (
            <div key={i} className="grid gap-2">
              {heading && <h3 className="font-semibold">{heading}</h3>}
              <DraftText content={content} />
            </div>
          ))}
        </section>
      ))}
    </article>
  );
}
