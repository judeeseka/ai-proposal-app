import { isAxiosError } from "axios";

/** Asking for a file makes the error answer a file too, so read the message back out of it. */
async function readFileError(error: unknown) {
  if (isAxiosError(error) && error.response?.data instanceof Blob) {
    const body = await error.response.data.text();
    try {
      error.response.data = JSON.parse(body);
    } catch {
      error.response.data = undefined;
    }
  }
  return error;
}

/** Saves the PDF that the request returns. Fails like any other request, with a message and reference. */
export async function downloadPdf(request: Promise<{ data: Blob }>, companyName: string | null) {
  const { data } = await request.catch(async (error: unknown) => {
    throw await readFileError(error);
  });
  const url = URL.createObjectURL(data);
  const link = document.createElement("a");
  link.href = url;
  // Characters that Windows or macOS don't allow in a file name.
  link.download = `Proposal for ${(companyName ?? "client").replace(/[\\/:*?"<>|]+/g, " ").trim()}.pdf`;
  link.click();
  // Some browsers read the address after the click has returned.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
