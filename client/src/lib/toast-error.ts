import { toast } from "sonner";
import { type ApiError, handleApiError } from "./handle-api-error";

export const toastApiError = ({ message, referenceId }: ApiError) =>
  toast.error(message, { description: referenceId && `Reference: ${referenceId}` });

export const toastError = (error: unknown) => toastApiError(handleApiError(error));
