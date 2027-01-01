"use client";

import { useQuery } from "@tanstack/react-query";
import { useSearchParams } from "next/navigation";
import { ErrorState } from "@/components/common/error-state";
import { PageHeading } from "@/components/common/page-heading";
import { Skeleton } from "@/components/ui/skeleton";
import { handleApiError } from "@/lib/handle-api-error";
import { proposalQueries } from "../api/queries/proposals";
import { ApprovalHistory } from "./approval-history";
import { DeliveryPanel } from "./delivery-panel";
import { DraftView } from "./draft-view";
import { FailedEmails } from "./failed-emails";
import { IntakeSummary } from "./intake-summary";
import { MaterialList } from "./material-list";
import { PdfButton } from "./pdf-button";
import { ProposalEditor } from "./proposal-editor";
import { ProposalStatus } from "./proposal-status";
import { ReturnedNotice } from "./returned-notice";
import { ReviewPanel } from "./review-panel";
import { VersionBar } from "./version-bar";

export function ProposalView({ id }: { id: string }) {
  const version = useSearchParams().get("version") ?? undefined;
  const { data: proposal, error, isFetching, refetch } = useQuery(proposalQueries.detail(id, version));

  if (!proposal && error) {
    const { message, referenceId } = handleApiError(error);
    return (
      <ErrorState
        title="This proposal didn't load"
        message={message}
        referenceId={referenceId}
        onRetry={() => refetch()}
        busy={isFetching}
      />
    );
  }

  if (!proposal) {
    return (
      <div role="status" className="grid gap-6">
        <span className="sr-only">Loading the proposal…</span>
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-96" />
      </div>
    );
  }

  const { companyName, clientName, status } = proposal.version;
  const submission = proposal.approvals[0];
  return (
    <>
      <PageHeading
        title={companyName ?? "Untitled proposal"}
        description={[clientName, `Owned by ${proposal.ownerName}`].filter(Boolean).join(" · ")}
        actions={
          <div className="flex flex-wrap items-center gap-3">
            <ProposalStatus
              status={status}
              sendFailed={status === "approved" && proposal.delivery?.lastSend?.status === "failed"}
            />
            {proposal.hasPdf && <PdfButton proposal={proposal} />}
          </div>
        }
      />
      <VersionBar proposal={proposal} />
      {proposal.failedEmails && proposal.failedEmails.length > 0 && (
        <FailedEmails proposalId={id} emails={proposal.failedEmails} />
      )}
      {status === "changes_requested" && submission && <ReturnedNotice approval={submission} />}
      {proposal.hasPdf && proposal.delivery && <DeliveryPanel proposal={proposal} delivery={proposal.delivery} />}
      {proposal.canEdit ? (
        <ProposalEditor key={proposal.version.versionNumber} proposal={proposal} />
      ) : (
        <div className="grid items-start gap-6 xl:grid-cols-2">
          <div className="grid min-w-0 gap-6">
            <IntakeSummary intake={proposal.version} />
            {/* Material belongs to the proposal, so it says nothing about an older version. */}
            {proposal.isLatest && <MaterialList proposal={proposal} />}
          </div>
          <div className="grid min-w-0 gap-6">
            <DraftView proposal={proposal} />
            {/* After the draft, so it's read first. A new submission starts a new form. */}
            {proposal.canApprove && submission && (
              <ReviewPanel key={submission.id} proposalId={id} approvalId={submission.id} />
            )}
          </div>
        </div>
      )}
      <ApprovalHistory proposal={proposal} />
    </>
  );
}
