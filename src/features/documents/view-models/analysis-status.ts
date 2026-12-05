import type { PresentationTone } from "@/lib/presentation";
import type {
  AttentionReason,
  DocumentStatus,
  StatusIcon,
  StatusShape,
  VaultStatusGroup,
} from "@/features/documents/view-models/document-status";

/**
 * The analysis state the API exposes on a document list item. `NONE` means no
 * analysis record exists yet. There is no queued state and no progress value.
 */
export type AnalysisStatus = "NONE" | "RUNNING" | "SUCCEEDED" | "FAILED";

export interface AnalysisStatusView {
  readonly status: AnalysisStatus;
  readonly label: string;
  readonly description: string;
  readonly icon: StatusIcon;
  readonly tone: PresentationTone;
  readonly shape: StatusShape;
  readonly group: VaultStatusGroup;
  readonly isProcessing: boolean;
  readonly attentionReason: AttentionReason | null;
}

type AnalysisStatusDescriptor = Omit<AnalysisStatusView, "status">;

const ANALYSIS_STATUS_VIEWS: Record<AnalysisStatus, AnalysisStatusDescriptor> =
  {
    NONE: {
      label: "Not started",
      description: "Analysis has not started.",
      icon: "inbox",
      tone: "neutral",
      shape: "hollow",
      group: "in_progress",
      isProcessing: false,
      attentionReason: null,
    },
    RUNNING: {
      label: "In progress",
      description: "Analysis is in progress.",
      icon: "scan-text",
      tone: "informative",
      shape: "half",
      group: "in_progress",
      isProcessing: true,
      attentionReason: null,
    },
    SUCCEEDED: {
      label: "Done",
      description: "Analysis is complete.",
      icon: "file-check",
      tone: "positive",
      shape: "filled",
      group: "ready",
      isProcessing: false,
      attentionReason: null,
    },
    FAILED: {
      label: "Didn't finish",
      description: "Analysis didn't finish.",
      icon: "circle-alert",
      tone: "critical",
      shape: "diamond",
      group: "attention",
      isProcessing: false,
      attentionReason: "PROCESSING_FAILED",
    },
  };

/** Lifecycles where the pipeline has stopped for good until the user retries. */
const STOPPED_LIFECYCLES: ReadonlySet<DocumentStatus> = new Set([
  "OCR_FAILED",
  "ANALYSIS_FAILED",
]);

/**
 * Presents the analysis state next to the document's lifecycle. The lifecycle
 * only refines the wording; it never creates progress.
 *
 * - A stopped lifecycle (OCR or analysis failed) wins over a stale `RUNNING`
 *   analysis row, so a failed document never reads "In progress".
 * - `NONE` while the lifecycle is `ANALYZING` reads "Waiting to start": the
 *   analysis is queued but has no record yet.
 * - `SUCCEEDED` with `NEEDS_CORRECTION` reads "Done, provisional".
 */
export function presentAnalysisStatus(
  analysisStatus: AnalysisStatus,
  lifecycle: DocumentStatus,
): AnalysisStatusView {
  if (analysisStatus === "RUNNING" && STOPPED_LIFECYCLES.has(lifecycle)) {
    return { status: "FAILED", ...ANALYSIS_STATUS_VIEWS.FAILED };
  }

  if (analysisStatus === "SUCCEEDED" && lifecycle === "NEEDS_CORRECTION") {
    return {
      status: analysisStatus,
      ...ANALYSIS_STATUS_VIEWS.SUCCEEDED,
      label: "Done, provisional",
      description:
        "Analysis is complete, but some details still need checking.",
      tone: "caution",
      group: "attention",
      attentionReason: "NEEDS_CORRECTION",
    };
  }

  if (analysisStatus === "NONE" && lifecycle === "ANALYZING") {
    return {
      status: analysisStatus,
      ...ANALYSIS_STATUS_VIEWS.NONE,
      label: "Waiting to start",
      description: "Analysis is waiting to begin.",
    };
  }

  return { status: analysisStatus, ...ANALYSIS_STATUS_VIEWS[analysisStatus] };
}
