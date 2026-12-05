import type { UploadBatchSummary } from "./upload-controller";

export type AfterBatchMode = "refresh" | "navigate";

/**
 * Where to go once a batch settles, or null to stay on the page and refresh.
 * Navigation happens only when nothing failed, so a failed file stays on
 * screen with its Retry button. One received file opens that document; several
 * open the vault.
 */
export function destinationAfterBatch(
  mode: AfterBatchMode,
  summary: UploadBatchSummary,
): string | null {
  if (
    mode !== "navigate" ||
    summary.failedCount > 0 ||
    summary.receivedDocumentIds.length === 0
  ) {
    return null;
  }

  return summary.receivedDocumentIds.length === 1
    ? `/documents/${summary.receivedDocumentIds[0]}`
    : "/documents";
}
