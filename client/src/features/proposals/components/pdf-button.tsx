import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useDownloadPdf } from "../hooks/use-proposal-mutations";
import type { Proposal } from "../types";

export function PdfButton({ proposal }: { proposal: Proposal }) {
  const download = useDownloadPdf(proposal);
  return (
    <Button variant="secondary" disabled={download.isPending} onClick={() => download.mutate()}>
      <Download aria-hidden />
      {download.isPending ? "Preparing…" : "Download PDF"}
    </Button>
  );
}
