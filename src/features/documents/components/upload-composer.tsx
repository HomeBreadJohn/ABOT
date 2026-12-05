"use client";

import * as React from "react";
import { FileUp } from "lucide-react";

import { Button } from "@/components/ui/button";
import { ComposerActions } from "@/features/documents/components/composer-actions";
import { QueuedFileChip } from "@/features/documents/components/queued-file-chip";
import { useCoarsePointer } from "@/features/documents/hooks/use-coarse-pointer";
import { useDropZone } from "@/features/documents/hooks/use-drop-zone";
import { useUploadQueue } from "@/features/documents/hooks/use-upload-queue";
import {
  LIFECYCLE_UPLOAD_POLICY,
  type UploadPolicy,
} from "@/features/documents/upload/upload-policy";
import type { UploadItem } from "@/features/documents/upload/upload-queue";
import { cn } from "@/lib/utils";

export interface UploadComposerProps {
  /** Smaller padding and shorter copy, for the dashboard. */
  readonly compact?: boolean;
  /** Defaults to the product upload policy. Must be serializable. */
  readonly policy?: UploadPolicy;
  /**
   * `navigate` opens the received document (or the vault for several) when a
   * batch succeeds. `refresh` stays put and refreshes once. Defaults to
   * `refresh` when compact and `navigate` otherwise.
   */
  readonly afterBatch?: "refresh" | "navigate";
  readonly className?: string;
}

export interface UploadComposerViewProps {
  readonly policy: UploadPolicy;
  readonly compact: boolean;
  readonly items: readonly UploadItem[];
  readonly announcement: string;
  readonly queuedCount: number;
  readonly isBusy: boolean;
  readonly showCamera: boolean;
  readonly isDragging: boolean;
  readonly dropZoneRef?: React.Ref<HTMLDivElement>;
  readonly onFiles: (files: readonly File[]) => void;
  readonly onStart: () => void;
  readonly onRetry: (itemId: string) => void;
  readonly onRemove: (itemId: string) => void;
  readonly className?: string;
}

function submitLabel(queuedCount: number, isBusy: boolean): string {
  if (queuedCount > 0) {
    return `Upload ${queuedCount} ${queuedCount === 1 ? "file" : "files"}`;
  }

  return isBusy ? "Uploading…" : "Upload";
}

/** Presentation only, so markup can be tested without a router. */
function UploadComposerView({
  announcement,
  className,
  compact,
  dropZoneRef,
  isBusy,
  isDragging,
  items,
  onFiles,
  onRemove,
  onRetry,
  onStart,
  policy,
  queuedCount,
  showCamera,
}: UploadComposerViewProps) {
  const helpId = React.useId();
  const hintId = React.useId();
  const canSubmit = queuedCount > 0;

  return (
    <section
      aria-label="Upload documents"
      className={cn("w-full", className)}
      data-compact={compact ? "true" : "false"}
      data-slot="upload-composer"
    >
      <div
        aria-describedby={helpId}
        className={cn(
          "rounded-2xl border-2 border-dashed border-ink-300 bg-surface text-center transition-colors",
          "data-[dragging=true]:border-brand-600 data-[dragging=true]:bg-brand-50",
          compact ? "p-4" : "p-6 sm:p-8",
        )}
        aria-label="File drop area"
        data-dragging={isDragging ? "true" : "false"}
        ref={dropZoneRef}
        role="group"
      >
        {compact ? null : (
          <span
            aria-hidden="true"
            className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-brand-100 text-brand-800"
          >
            <FileUp className="h-6 w-6" strokeWidth={1.75} />
          </span>
        )}
        <p className="text-sm font-medium text-ink-950 sm:text-base">
          {isDragging
            ? "Release to add your files"
            : "Drag and drop files here, or choose them"}
        </p>
        <p className="mx-auto mt-1 mb-4 max-w-md text-xs text-ink-600 sm:text-sm" id={helpId}>
          {policy.formatsLabel}. Up to {policy.maxSizeLabel} each, and up to{" "}
          {policy.maxFilesPerBatch} files at a time.
        </p>
        <ComposerActions
          onFiles={onFiles}
          policy={policy}
          showCamera={showCamera}
        />
      </div>

      <div
        aria-atomic="true"
        aria-live="polite"
        className="sr-only"
        role="status"
      >
        {announcement}
      </div>

      {items.length > 0 ? (
        <ul aria-label="Files to upload" className="mt-4 space-y-2">
          {items.map((item) => (
            <QueuedFileChip
              item={item}
              key={item.id}
              onRemove={onRemove}
              onRetry={onRetry}
              policy={policy}
            />
          ))}
        </ul>
      ) : null}

      <div className="mt-4 flex flex-wrap items-center justify-end gap-3">
        {canSubmit ? null : (
          <p className="text-xs text-ink-600" id={hintId}>
            {items.length === 0
              ? "Add a file to start uploading."
              : "No files are waiting to upload."}
          </p>
        )}
        <Button
          aria-describedby={canSubmit ? undefined : hintId}
          className="h-11"
          disabled={!canSubmit}
          onClick={onStart}
          type="button"
        >
          {submitLabel(queuedCount, isBusy)}
        </Button>
      </div>
    </section>
  );
}

/**
 * Upload composer: choose files, drag and drop, camera (touch devices) and
 * gallery, with a per-file queue. Reusable on the dashboard with `compact`.
 * Bytes go straight from the browser to Storage through a signed URL; this
 * component imports only the API client, never server code.
 */
function UploadComposer({
  afterBatch,
  className,
  compact = false,
  policy = LIFECYCLE_UPLOAD_POLICY,
}: UploadComposerProps) {
  const queue = useUploadQueue(policy, {
    afterBatch: afterBatch ?? (compact ? "refresh" : "navigate"),
  });
  const showCamera = useCoarsePointer();
  const dropZoneRef = React.useRef<HTMLDivElement>(null);
  const { isDragging } = useDropZone(dropZoneRef, queue.addFiles);

  return (
    <UploadComposerView
      announcement={queue.announcement}
      className={className}
      compact={compact}
      dropZoneRef={dropZoneRef}
      isBusy={queue.isBusy}
      isDragging={isDragging}
      items={queue.items}
      onFiles={queue.addFiles}
      onRemove={queue.remove}
      onRetry={queue.retry}
      onStart={queue.start}
      policy={policy}
      queuedCount={queue.queuedCount}
      showCamera={showCamera}
    />
  );
}

export { UploadComposer, UploadComposerView };
