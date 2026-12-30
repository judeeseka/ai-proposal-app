import { extractText as readPages, getDocumentProxy } from "unpdf";
import { describeError } from "./errors/app-error.js";
import { UnprocessableEntityError } from "./errors/http-error.js";
import { logger } from "./logger.js";

const MAX_PDF_PAGES = 200;

const refuse = (message: string) => new UnprocessableEntityError(message, "unreadable_file");

async function fromPdf(data: Buffer) {
  // The format allows a little junk before the signature.
  if (!data.subarray(0, 1024).includes("%PDF-")) throw refuse("That file isn't a valid PDF.");
  let pdf: Awaited<ReturnType<typeof getDocumentProxy>> | undefined;
  try {
    pdf = await getDocumentProxy(new Uint8Array(data));
    if (pdf.numPages > MAX_PDF_PAGES) throw refuse(`PDFs can have up to ${MAX_PDF_PAGES} pages.`);
    const { text } = await readPages(pdf, { mergePages: false });
    return text.join("\n\n");
  } catch (error) {
    if (error instanceof UnprocessableEntityError) throw error;
    if (error instanceof Error && error.name === "PasswordException") {
      throw refuse("That PDF is password protected. Remove the password and try again.");
    }
    logger.warn({ error: describeError(error) }, "PDF could not be read");
    throw refuse("We couldn't read that PDF. Try exporting it again, or paste the text.");
  } finally {
    await pdf?.loadingTask.destroy();
  }
}

function fromText(data: Buffer) {
  try {
    const text = new TextDecoder("utf-8", { fatal: true }).decode(data);
    if (!text.includes("\0")) return text;
  } catch {
    // Reported below.
  }
  throw refuse("That isn't a plain text file. Save it as UTF-8 text and try again.");
}

const readers = {
  pdf: { mimeType: "application/pdf", read: fromPdf },
  txt: { mimeType: "text/plain", read: fromText },
  md: { mimeType: "text/markdown", read: fromText },
};

/** Goes by the extension, then checks that the content matches. Browsers' own type labels vary too much. */
export async function extractText(filename: string, data: Buffer) {
  const extension = filename.toLowerCase().split(".").pop() ?? "";
  if (!Object.hasOwn(readers, extension)) throw refuse("Upload a TXT, MD or PDF file.");
  const { mimeType, read } = readers[extension as keyof typeof readers];
  // eslint-disable-next-line no-control-regex
  const text = (await read(data)).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim();
  if (!text) throw refuse("We found no text in that file. Scanned pages and images can't be read, so paste the text instead.");
  return { mimeType, text };
}
