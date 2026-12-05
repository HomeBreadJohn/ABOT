import { SAFE_API_MESSAGES } from "@/lib/api-client/safe-messages";

import type { FileRejectionReason } from "./upload-helpers";
import type { UploadFailureCode } from "./upload-errors";
import type { UploadPolicy } from "./upload-policy";
import type { UploadPhase } from "./upload-queue";

/** Visible label for each phase. None of them claims reading has started. */
export const PHASE_LABELS: Record<UploadPhase["kind"], string> = {
  rejected: "Not uploaded",
  queued: "Ready to upload",
  preparing: "Preparing upload",
  uploading: "Uploading",
  finalizing: "Confirming upload",
  done: "Document received",
  failed: "Upload failed",
};

/**
 * Fixed copy for files the browser rejects before upload. Format and size
 * wording comes from the policy so it cannot drift from what is enforced.
 */
export function rejectionMessage(
  reason: FileRejectionReason,
  policy: UploadPolicy,
): string {
  switch (reason) {
    case "UNSUPPORTED_TYPE":
      return `This file type isn't supported. Choose a ${policy.formatsLabel} file.`;
    case "EMPTY_FILE":
      return "This file is empty. Choose another file.";
    case "FILE_TOO_LARGE":
      return `This file is too large. Choose a file up to ${policy.maxSizeLabel}.`;
    case "DUPLICATE":
      return "This file is already in the upload list.";
    case "TOO_MANY_FILES":
      return `You can add up to ${policy.maxFilesPerBatch} files at a time. Remove a file or upload these first, then add more.`;
    case "CONTENT_MISMATCH":
      return "The contents of this file don't match its file type. Choose another file.";
  }
}

/** Fixed copy for a failed step. API codes reuse the shared safe messages. */
export function failureMessage(code: UploadFailureCode): string {
  if (code === "NETWORK") {
    return "The connection was interrupted. Check your connection and try again.";
  }

  return SAFE_API_MESSAGES[code];
}
