import type { ApiErrorCode } from "@/contracts";
import { ApiClientError } from "@/lib/api-client/client";

import type { XhrUploadFailureReason } from "./xhr-transport";

/** A failure code the queue can show: an API code, or a lost connection. */
export type UploadFailureCode = ApiErrorCode | "NETWORK";

export interface UploadFailure {
  readonly code: UploadFailureCode;
  readonly retryable: boolean;
}

/**
 * Codes where trying the same request again can succeed. UNAUTHENTICATED is
 * retryable because the person may sign in again in another tab; the file is
 * still in this tab's memory.
 */
const RETRYABLE_CODES: ReadonlySet<UploadFailureCode> = new Set([
  "UNAUTHENTICATED",
  "CONFLICT",
  "NOT_READY",
  "RATE_LIMITED",
  "PROVIDER_UNAVAILABLE",
  "INTERNAL_ERROR",
  "NETWORK",
]);

/**
 * Classifies anything thrown by an api-client call. Only the code is kept;
 * the thrown message is never read, so raw server text cannot reach the UI.
 * Non-API errors are connection failures (fetch rejects with a TypeError),
 * except response-validation errors, which are reported as internal.
 */
export function classifyApiFailure(error: unknown): UploadFailure {
  if (error instanceof ApiClientError) {
    return { code: error.code, retryable: RETRYABLE_CODES.has(error.code) };
  }

  if (error instanceof Error && error.name === "ZodError") {
    return { code: "INTERNAL_ERROR", retryable: true };
  }

  return { code: "NETWORK", retryable: true };
}

/**
 * Classifies a failed byte transfer to Storage. `ticketRejected` is true when
 * the signed URL itself was refused, so a retry must register again.
 */
export function classifyStorageFailure(
  reason: Exclude<XhrUploadFailureReason, "aborted">,
  status: number | null,
): UploadFailure & { readonly ticketRejected: boolean } {
  if (reason === "network" || status === null) {
    return { code: "NETWORK", retryable: true, ticketRejected: false };
  }

  if (status === 400 || status === 401 || status === 403 || status === 404) {
    // The signed URL expired or was refused. A new registration fixes it.
    return {
      code: "PROVIDER_UNAVAILABLE",
      retryable: true,
      ticketRejected: true,
    };
  }

  if (status === 413) {
    return { code: "INVALID_REQUEST", retryable: false, ticketRejected: false };
  }

  if (status === 415) {
    return { code: "UNSUPPORTED_FILE", retryable: false, ticketRejected: false };
  }

  if (status === 429) {
    return { code: "RATE_LIMITED", retryable: true, ticketRejected: false };
  }

  if (status >= 500) {
    return {
      code: "PROVIDER_UNAVAILABLE",
      retryable: true,
      ticketRejected: false,
    };
  }

  return { code: "INVALID_REQUEST", retryable: false, ticketRejected: false };
}
