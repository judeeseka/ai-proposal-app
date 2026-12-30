import type { Response } from "express";

/** The browser names the file, because the request that fetches it isn't a normal download. */
export const sendPdf = (res: Response, pdf: Buffer) => void res.type("application/pdf").send(pdf);
