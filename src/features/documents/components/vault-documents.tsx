"use client";

import { useRouter } from "next/navigation";
import {
  useEffect,
  useMemo,
  useRef,
  useSyncExternalStore,
  type ReactNode,
} from "react";

import {
  createDeleteDocumentController,
  type DeleteDocumentClient,
} from "@/features/documents/components/delete-document-controller";
import { DeleteDocumentDialog } from "@/features/documents/components/delete-document-dialog";
import { DocumentList } from "@/features/documents/components/document-list";
import type { DocumentCardView } from "@/features/documents/view-models";
import { deleteDocument } from "@/lib/api-client/documents";

const defaultClient: DeleteDocumentClient = { deleteDocument };

/**
 * The vault's list with per-row delete. It stays mounted when the list becomes
 * empty, so the "deleted" announcement is not lost while the refreshed page
 * swaps in the empty state.
 *
 * `client` exists so tests and stories can supply a fake; the page uses the
 * real same-origin API client.
 */
function VaultDocuments({
  documents,
  emptyState,
  client = defaultClient,
}: {
  documents: readonly DocumentCardView[];
  /** Server-rendered empty or no-match state, shown when no row remains. */
  emptyState: ReactNode;
  client?: DeleteDocumentClient;
}) {
  const router = useRouter();
  const controller = useMemo(
    () =>
      createDeleteDocumentController({
        client,
        onDeleted: () => router.refresh(),
      }),
    [client, router],
  );
  const state = useSyncExternalStore(
    controller.subscribe,
    controller.getState,
    controller.getState,
  );
  const triggerRef = useRef<HTMLElement | null>(null);
  const noticeRef = useRef<HTMLDivElement>(null);
  const wasOpen = useRef(false);

  // When the confirmation closes, put focus back on the button that opened it.
  // After a successful delete that row is gone, so focus goes to the notice.
  useEffect(() => {
    const isOpen = state.target !== null;
    if (wasOpen.current && !isOpen) {
      const trigger = triggerRef.current;
      (trigger?.isConnected ? trigger : noticeRef.current)?.focus();
    }
    wasOpen.current = isOpen;
  }, [state.target]);

  const removed = new Set(state.removedIds);
  const visible = documents.filter((document) => !removed.has(document.id));

  return (
    <>
      <div
        ref={noticeRef}
        role="status"
        aria-live="polite"
        tabIndex={-1}
        className="outline-none"
      >
        {state.notice ? (
          <p className="text-body-sm border-tone-positive-border bg-tone-positive-bg text-tone-positive-fg mb-4 rounded-md border px-3 py-2">
            {state.notice}
          </p>
        ) : null}
      </div>

      {visible.length > 0 ? (
        <DocumentList
          documents={visible}
          onDelete={(view, trigger) => {
            triggerRef.current = trigger;
            controller.open({ documentId: view.id, title: view.title });
          }}
        />
      ) : (
        emptyState
      )}

      {state.target ? (
        <DeleteDocumentDialog
          target={state.target}
          pending={state.pending}
          error={state.error}
          onCancel={controller.cancel}
          onConfirm={() => void controller.confirm()}
        />
      ) : null}
    </>
  );
}

export { VaultDocuments };
