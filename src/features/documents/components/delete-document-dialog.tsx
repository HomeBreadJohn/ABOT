"use client";

import { useEffect, useId, useRef } from "react";

import { Button } from "@/components/ui/button";
import { FormMessage } from "@/components/ui/form-message";
import {
  OCR_COPY_NOTICE,
  type DeleteTarget,
} from "@/features/documents/components/delete-document-controller";

/**
 * Accessible delete confirmation built on the native modal `<dialog>`, which
 * makes the rest of the page inert (the focus trap) and closes on Escape.
 * Render it only while a confirmation is open; the parent returns focus to the
 * control that opened it once `target` becomes null.
 */
function DeleteDocumentDialog({
  target,
  pending,
  error,
  onCancel,
  onConfirm,
}: {
  target: DeleteTarget;
  pending: boolean;
  /** Fixed safe copy from the last failed delete, if any. */
  error: string | null;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const descriptionId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) {
      return;
    }
    if (!dialog.open && typeof dialog.showModal === "function") {
      dialog.showModal();
    }
    // Start on the safe choice for a destructive action.
    cancelRef.current?.focus();
    return () => {
      if (dialog.open) {
        dialog.close();
      }
    };
  }, []);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
      onCancel={(event) => {
        // Escape. The parent decides; it ignores this while a delete runs.
        event.preventDefault();
        onCancel();
      }}
      className="bg-surface text-ink border-hairline shadow-raised m-auto w-[calc(100%-2rem)] max-w-md rounded-xl border p-5 backdrop:bg-black/40 sm:p-6"
    >
      <h2 id={titleId} className="text-heading text-ink text-lg font-semibold">
        Delete &ldquo;{target.title}&rdquo;?
      </h2>
      <div id={descriptionId} className="text-body-sm text-ink-muted mt-3 grid gap-2">
        <p>
          This permanently deletes the file, its report and everything derived
          from it. It cannot be undone.
        </p>
        <p>{OCR_COPY_NOTICE}</p>
      </div>
      <p className="sr-only" role="status">
        {pending ? "Deleting the document" : ""}
      </p>
      {error ? (
        <FormMessage variant="error" className="mt-4">
          {error}
        </FormMessage>
      ) : null}
      <div className="mt-5 flex flex-wrap justify-end gap-3">
        <Button
          ref={cancelRef}
          type="button"
          variant="secondary"
          className="min-h-11 aria-disabled:opacity-50"
          aria-disabled={pending}
          onClick={onCancel}
        >
          Cancel
        </Button>
        <Button
          type="button"
          variant="danger"
          className="min-h-11 aria-disabled:opacity-50"
          aria-disabled={pending}
          onClick={onConfirm}
        >
          {pending ? "Deleting\u2026" : "Delete document"}
        </Button>
      </div>
    </dialog>
  );
}

export { DeleteDocumentDialog };
