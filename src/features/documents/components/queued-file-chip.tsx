"use client";

import Link from "next/link";
import {
  CircleAlert,
  CircleCheck,
  FileText,
  LoaderCircle,
  RotateCcw,
  X,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  failureMessage,
  PHASE_LABELS,
  rejectionMessage,
} from "@/features/documents/upload/upload-messages";
import type { UploadPolicy } from "@/features/documents/upload/upload-policy";
import {
  canRemoveItem,
  getUploadProgressPercentage,
  type UploadItem,
  type UploadPhase,
} from "@/features/documents/upload/upload-queue";
import { cn } from "@/lib/utils";

export interface QueuedFileChipProps {
  readonly item: UploadItem;
  /** Supplies the fixed rejection copy (formats, size and file limits). */
  readonly policy: UploadPolicy;
  readonly onRetry: (itemId: string) => void;
  readonly onRemove: (itemId: string) => void;
  readonly className?: string;
}

/** Border and icon colour per phase. Never the only signal: text and icon too. */
const phaseBorder: Record<UploadPhase["kind"], string> = {
  rejected: "border-warning",
  queued: "border-ink-200",
  preparing: "border-ink-300",
  uploading: "border-ink-300",
  finalizing: "border-ink-300",
  done: "border-success",
  failed: "border-danger",
};

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) {
    return "Unknown size";
  }

  if (bytes < 1024) {
    return `${Math.round(bytes)} B`;
  }

  const units = ["KB", "MB", "GB"];
  let value = bytes;
  let unitIndex = -1;

  while (value >= 1024 && unitIndex < units.length - 1) {
    value /= 1024;
    unitIndex += 1;
  }

  return `${value.toFixed(value >= 100 || unitIndex === 0 ? 0 : 1)} ${units[unitIndex]}`;
}

function errorFor(phase: UploadPhase, policy: UploadPolicy): string | null {
  if (phase.kind === "rejected") {
    return rejectionMessage(phase.reason, policy);
  }

  if (phase.kind === "failed") {
    return failureMessage(phase.code);
  }

  return null;
}

function progressText(
  phase: Extract<UploadPhase, { kind: "uploading" }>,
): string {
  if (phase.total === null || phase.total <= 0) {
    return "Uploading…";
  }

  const percentage = getUploadProgressPercentage(phase);
  const suffix = percentage === null ? "" : ` · ${percentage}%`;
  return `${formatBytes(phase.loaded)} of ${formatBytes(phase.total)}${suffix}`;
}

function PhaseIcon({ phase }: { readonly phase: UploadPhase }) {
  const className = "h-4 w-4 shrink-0";

  switch (phase.kind) {
    case "done":
      return (
        <CircleCheck aria-hidden="true" className={cn(className, "text-success")} />
      );
    case "failed":
    case "rejected":
      return (
        <CircleAlert
          aria-hidden="true"
          className={cn(className, phase.kind === "failed" ? "text-danger" : "text-warning")}
        />
      );
    case "preparing":
    case "uploading":
    case "finalizing":
      return (
        <LoaderCircle
          aria-hidden="true"
          className={cn(className, "motion-safe:animate-spin text-ink-600")}
        />
      );
    case "queued":
      return null;
  }
}

function QueuedFileChip({
  className,
  item,
  onRemove,
  onRetry,
  policy,
}: QueuedFileChipProps) {

  const { phase } = item;
  const message = errorFor(phase, policy);
  const canRetry = phase.kind === "failed" && phase.retryable;
  const removable = canRemoveItem(phase);

  return (
    <li
      className={cn(
        "flex flex-col gap-3 rounded-xl border bg-surface p-3 sm:p-4",
        phaseBorder[phase.kind],
        className,
      )}
      data-phase={phase.kind}
      data-slot="queued-file-chip"
    >
      <div className="flex min-w-0 items-start gap-3">
        <span
          aria-hidden="true"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-ink-100 text-ink-600"
        >
          <FileText className="h-5 w-5" strokeWidth={1.75} />
        </span>

        <div className="min-w-0 flex-1">
          <p
            className="truncate text-sm font-medium text-ink-950"
            title={item.displayName}
          >
            {item.displayName}
          </p>
          <p className="text-xs text-ink-500">{formatBytes(item.file.size)}</p>
        </div>

        <p
          className="inline-flex shrink-0 items-center gap-1.5 text-sm font-medium text-ink-900"
        >
          <PhaseIcon phase={phase} />
          <span className="sr-only">Status: </span>
          {PHASE_LABELS[phase.kind]}
        </p>
      </div>

      {phase.kind === "uploading" ? (
        <div className="space-y-1.5">
          <progress
            aria-label={`Upload progress for ${item.displayName}`}
            className="h-2 w-full overflow-hidden rounded-full accent-brand-600"
            max={phase.total ?? undefined}
            value={phase.total === null ? undefined : phase.loaded}
          />
          <p className="text-xs text-ink-600">{progressText(phase)}</p>
        </div>
      ) : null}

      {message ? (
        <p
          className="flex items-start gap-2 text-sm text-ink-900"
          role="alert"
        >
          <CircleAlert
            aria-hidden="true"
            className={cn(
              "mt-0.5 h-4 w-4 shrink-0",
              phase.kind === "failed" ? "text-danger" : "text-warning",
            )}
          />
          <span>
            {message}
            {phase.kind === "failed" && phase.code === "UNAUTHENTICATED" ? (
              <>
                {" "}
                {/* New tab: signing in here would reload the page and drop the queued files. */}
                <Link
                  className="font-medium underline underline-offset-2"
                  href="/login?reason=session-expired"
                  rel="noopener noreferrer"
                  target="_blank"
                >
                  Sign in again (opens in a new tab)
                </Link>
                , then choose Retry.
              </>
            ) : null}
          </span>
        </p>
      ) : null}

      <div className="flex flex-wrap items-center justify-end gap-2">
        {phase.kind === "done" ? (
          <Button asChild size="sm" variant="secondary" className="h-11 min-w-11">
            <Link
              aria-label={`View ${item.displayName}`}
              href={`/documents/${phase.documentId}`}
            >
              View document
            </Link>
          </Button>
        ) : null}
        {canRetry ? (
          <Button
            aria-label={`Retry upload of ${item.displayName}`}
            className="h-11 min-w-11"
            onClick={() => onRetry(item.id)}
            size="sm"
            type="button"
            variant="secondary"
          >
            <RotateCcw aria-hidden="true" className="h-4 w-4" strokeWidth={1.75} />
            <span>Retry</span>
          </Button>
        ) : null}
        <Button
          aria-label={`Remove ${item.displayName} from the upload list`}
          className="h-11 min-w-11"
          disabled={!removable}
          onClick={() => onRemove(item.id)}
          size="sm"
          type="button"
          variant="ghost"
        >
          <X aria-hidden="true" className="h-4 w-4" strokeWidth={1.75} />
          <span>Remove</span>
        </Button>
      </div>
    </li>
  );
}

export { QueuedFileChip, formatBytes };
