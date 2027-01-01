import type { ReactNode } from "react";
import { Card } from "@/components/common/card";
import { DraftText } from "@/components/common/draft-text";
import { Notice } from "@/components/common/notice";
import { formatCalendarDay } from "@/lib/format-date";
import type { Proposal, Section, SectionKind, Term } from "../types";
import { fieldLabels, missingTerm, sectionLabels } from "../utils";
import { SectionText } from "./section-text";

function Part({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="grid gap-3">
      <h3 className="font-semibold">{title}</h3>
      {children}
    </div>
  );
}

type Props = {
  proposal: Proposal;
  /** Replaces the plain text with something the owner can change. */
  renderSection?: (section: Section) => ReactNode;
  renderTerm?: (term: Term, content: string | null) => ReactNode;
};

const readOnly = ({ content, warnings, outdated }: Section) => (
  <>
    {outdated && <Notice>The intake or material changed after this was written.</Notice>}
    <SectionText content={content} warnings={warnings} />
  </>
);

const readOnlyTerm = (term: Term, content: string | null) => <DraftText content={content ?? missingTerm(term)} />;

/** The draft in template order. Timeline and pricing come straight from the intake (FR-7). */
export function DraftView({ proposal, renderSection = readOnly, renderTerm = readOnlyTerm }: Props) {
  const { version, sections, conflicts, nextSteps } = proposal;
  if (sections.length === 0) {
    return (
      <Card title="Draft">
        <p className="text-ink-muted">Nothing has been generated yet.</p>
      </Card>
    );
  }

  const section = (kind: SectionKind) => {
    const found = sections.find((item) => item.kind === kind);
    return found && renderSection(found);
  };

  return (
    <Card title="Draft">
      {conflicts.length > 0 && (
        <Notice>
          <p className="font-medium">Supporting material disagrees with the intake. The draft follows the intake.</p>
          <ul className="mt-1 grid list-disc gap-1 pl-4">
            {conflicts.map((conflict, i) => (
              <li key={i}>
                {fieldLabels[conflict.field]}: “{conflict.formValue}” in the intake, “{conflict.materialValue}” in{" "}
                {conflict.source}
              </li>
            ))}
          </ul>
        </Notice>
      )}
      <article className="grid gap-6">
        <header>
          <p className="text-lg font-semibold wrap-anywhere">Proposal for {version.clientName}</p>
          <p className="text-[13px] wrap-anywhere text-ink-muted">
            Prepared by {version.salespersonName}
            {version.dateOfCall && ` · ${formatCalendarDay(version.dateOfCall)}`}
          </p>
        </header>
        <Part title="1. Introduction">{section("introduction")}</Part>
        <Part title="2. Proposed solution">
          <h4 className="font-medium">{sectionLabels.project_scope}</h4>
          {section("project_scope")}
          <h4 className="font-medium">{sectionLabels.recommended_approach}</h4>
          {section("recommended_approach")}
        </Part>
        <Part title="3. Deliverables">{section("deliverables")}</Part>
        <Part title="4. Timeline">{renderTerm("timeline", version.proposedTimeline)}</Part>
        <Part title="5. Pricing">{renderTerm("pricing", version.estimatedPricing)}</Part>
        <Part title="6. Next steps">
          <DraftText content={nextSteps} />
        </Part>
      </article>
    </Card>
  );
}
