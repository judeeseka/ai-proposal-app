export type ProposalDocument = {
  title: string;
  companyName: string;
  preparedBy: string;
  dateOfCall: string | null;
  parts: { heading: string; texts: { heading?: string; content: string }[] }[];
};

export type ClientDecision = "accepted" | "declined";
export type ClientResponse = { decision: ClientDecision; comment: string | null; decidedAt: string };

/** The response is null until the client answers. */
export type Review = { document: ProposalDocument; response: ClientResponse | null };
