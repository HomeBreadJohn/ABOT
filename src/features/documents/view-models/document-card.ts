import type { AllowedMimeType, DocumentCategory, DocumentLifecycle } from "@/contracts";
import type { DocumentListItem } from "@/features/documents/types";
import {
  type AnalysisStatusView,
  presentAnalysisStatus,
} from "@/features/documents/view-models/analysis-status";
import {
  type CategoryView,
  presentCategory,
} from "@/features/documents/view-models/category";
import {
  type DocumentStatusView,
  presentDocumentStatus,
} from "@/features/documents/view-models/document-status";

/**
 * A document as the vault sees it: exactly one row of `listDocuments(userId)`.
 *
 * `status` and `failureReason` are legacy fields still read by
 * `src/features/dashboard/view-models/attention.ts`. The API never sends them,
 * so nothing here uses them. Remove them when task 10.1 rewrites that file.
 */
export type DocumentSummaryForView = DocumentListItem & {
  /** @deprecated Never populated; use `lifecycle`. */
  readonly status?: DocumentLifecycle;
  /** @deprecated Never populated; see `failureReasonFor`. */
  readonly failureReason?: string | null;
};

export interface DeadlineLabel {
  /** The API's ISO datetime, for the `dateTime` attribute. */
  readonly iso: string;
  /** Asia/Manila wall-clock date and time, for example "Dec 5, 2026, 9:00 AM". */
  readonly label: string;
}

export interface DocumentCardView {
  readonly id: string;
  readonly href: `/documents/${string}`;
  readonly title: string;
  readonly category: CategoryView;
  readonly uploadedAt: { readonly iso: string; readonly label: string };
  readonly status: DocumentStatusView;
  readonly analysis: AnalysisStatusView;
  /** From the reminders table; null when there is none or it cannot be read. */
  readonly nextDeadline: DeadlineLabel | null;
  /** The API's own flag. Its reason (status or a near date) is not known here. */
  readonly needsAttention: boolean;
  /** Fixed safe copy for failed lifecycles; null otherwise. */
  readonly failureReason: string | null;
}

const MANILA_TIME_ZONE = "Asia/Manila";

const FILE_TYPE_LABELS: Readonly<Record<AllowedMimeType, string>> = {
  "application/pdf": "PDF",
  "image/jpeg": "JPEG image",
  "image/png": "PNG image",
  "image/tiff": "TIFF image",
  "image/webp": "WebP image",
};

const MANILA_DATE_FORMATTER = new Intl.DateTimeFormat("en-PH", {
  timeZone: MANILA_TIME_ZONE,
  year: "numeric",
  month: "short",
  day: "numeric",
});

const MANILA_DATE_TIME_FORMATTER = new Intl.DateTimeFormat("en-US", {
  timeZone: MANILA_TIME_ZONE,
  year: "numeric",
  month: "short",
  day: "numeric",
  hour: "numeric",
  minute: "2-digit",
  hour12: true,
});

function parseInstant(value: string): Date | null {
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

/** The upload date as seen in Asia/Manila. */
export function formatUploadedDate(value: string): string {
  const parsed = parseInstant(value);
  return parsed ? MANILA_DATE_FORMATTER.format(parsed) : "Date unavailable";
}

/**
 * A deadline instant as Asia/Manila wall-clock text, built from parts so the
 * output does not depend on the ICU version's spacing around the AM/PM mark.
 * Returns null for a value that is not a real instant, so nothing is guessed.
 */
export function formatManilaDeadline(value: string): string | null {
  const parsed = parseInstant(value);
  if (!parsed) {
    return null;
  }
  const parts = Object.fromEntries(
    MANILA_DATE_TIME_FORMATTER.formatToParts(parsed).map((part) => [
      part.type,
      part.value,
    ]),
  );
  return `${parts.month} ${parts.day}, ${parts.year}, ${parts.hour}:${parts.minute} ${String(parts.dayPeriod).toUpperCase()}`;
}

export function formatCategory(
  category: DocumentCategory | null,
): CategoryView {
  return presentCategory(category);
}

export function formatFileType(mimeType: string | null | undefined): string {
  if (!mimeType) {
    return "Unknown file type";
  }
  return (
    FILE_TYPE_LABELS[mimeType.trim().toLowerCase() as AllowedMimeType] ??
    "Unknown file type"
  );
}

export function formatFileSize(fileSize: number | null | undefined): string {
  if (
    fileSize === null ||
    fileSize === undefined ||
    !Number.isFinite(fileSize) ||
    fileSize < 0
  ) {
    return "Unknown size";
  }

  if (fileSize < 1024) {
    return `${fileSize} B`;
  }

  const units = ["KB", "MB", "GB", "TB"];
  let value = fileSize;
  let unitIndex = -1;

  do {
    value /= 1024;
    unitIndex += 1;
  } while (value >= 1024 && unitIndex < units.length - 1);

  const rounded = value >= 10 ? value.toFixed(0) : value.toFixed(1);
  return `${Number(rounded)} ${units[unitIndex]}`;
}

const FAILURE_REASONS: Readonly<
  Partial<Record<DocumentLifecycle, string>>
> = {
  OCR_FAILED:
    "We couldn't read this file. Try a clearer photo or a different file.",
  ANALYSIS_FAILED:
    "We couldn't finish understanding this document. It's safe, and you can try again.",
};

/**
 * Fixed safe copy for a failed lifecycle. The API sends no failure text, and
 * raw provider or database errors must never reach the screen.
 */
export function failureReasonFor(lifecycle: DocumentLifecycle): string | null {
  return FAILURE_REASONS[lifecycle] ?? null;
}

/** Encode the identifier so an opaque document id cannot add path segments. */
export function documentHref(documentId: string): `/documents/${string}` {
  return `/documents/${encodeURIComponent(documentId)}`;
}

/**
 * Builds the vault row from a real list item. Every value comes from the item
 * itself; nothing is invented.
 */
export function toDocumentCardView(
  document: DocumentSummaryForView,
  /** @deprecated Ignored. Kept so the dashboard's existing call compiles. */
  _legacyContext?: unknown,
): DocumentCardView {
  const deadlineLabel =
    document.nextDeadline === null
      ? null
      : formatManilaDeadline(document.nextDeadline);

  return {
    id: document.documentId,
    href: documentHref(document.documentId),
    title: document.title,
    category: formatCategory(document.category),
    uploadedAt: {
      iso: document.createdAt,
      label: formatUploadedDate(document.createdAt),
    },
    status: presentDocumentStatus(document.lifecycle),
    analysis: presentAnalysisStatus(document.analysisStatus, document.lifecycle),
    nextDeadline:
      document.nextDeadline !== null && deadlineLabel !== null
        ? { iso: document.nextDeadline, label: deadlineLabel }
        : null,
    needsAttention: document.needsAttention,
    failureReason: failureReasonFor(document.lifecycle),
  };
}
