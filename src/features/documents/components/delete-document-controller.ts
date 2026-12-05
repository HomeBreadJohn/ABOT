/**
 * Framework-free state machine behind the vault's delete confirmation. Keeping
 * it outside React lets the cancel, success and failure paths run in plain
 * unit tests with a fake client. The component only binds it to React.
 */
import type { deleteDocument } from "@/lib/api-client/documents";
import { safeMessageFor } from "@/lib/api-client/safe-messages";

/** The single API call the confirmation needs. Tests inject a fake. */
export type DeleteDocumentClient = {
  deleteDocument: typeof deleteDocument;
};

/**
 * Shown in the confirmation before anything is deleted. The API's own `note`
 * only comes back after the delete succeeds, so this fixed copy states the same
 * limit up front.
 */
export const OCR_COPY_NOTICE =
  "The copy held by our OCR provider cannot be deleted through the API.";

/** Used after a delete when the API returns an empty `note`. */
export const DELETED_FALLBACK_NOTICE = `The file and everything derived from it were deleted. ${OCR_COPY_NOTICE}`;

export type DeleteTarget = {
  readonly documentId: string;
  readonly title: string;
};

export type DeleteDocumentState = {
  /** The document the open confirmation is about, or null when closed. */
  readonly target: DeleteTarget | null;
  readonly pending: boolean;
  /** Fixed safe copy for the last failed delete; the confirmation stays open. */
  readonly error: string | null;
  /** Result of the last successful delete, for a polite announcement. */
  readonly notice: string | null;
  /** Documents deleted in this session, hidden until the refreshed list lands. */
  readonly removedIds: readonly string[];
};

export const INITIAL_DELETE_STATE: DeleteDocumentState = {
  target: null,
  pending: false,
  error: null,
  notice: null,
  removedIds: [],
};

export type DeleteDocumentController = {
  getState(): DeleteDocumentState;
  subscribe(listener: () => void): () => void;
  /** Opens the confirmation for one document. No request is made. */
  open(target: DeleteTarget): void;
  /** Closes the confirmation without deleting. Ignored while a delete runs. */
  cancel(): void;
  /** Deletes the open target. Resolves true on success. */
  confirm(): Promise<boolean>;
};

export function createDeleteDocumentController(options: {
  client: DeleteDocumentClient;
  /** Called after a successful delete, for example `router.refresh()`. */
  onDeleted?: () => void;
}): DeleteDocumentController {
  const { client, onDeleted } = options;
  let state = INITIAL_DELETE_STATE;
  const listeners = new Set<() => void>();
  // React state is asynchronous, so a synchronous guard stops a double click
  // from sending two deletes.
  let inFlight = false;

  function update(patch: Partial<DeleteDocumentState>) {
    state = { ...state, ...patch };
    listeners.forEach((listener) => listener());
  }

  return {
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    open(target) {
      if (inFlight) return;
      update({ target, error: null, notice: null });
    },
    cancel() {
      if (inFlight) return;
      update({ target: null, error: null });
    },
    async confirm() {
      const target = state.target;
      if (!target || inFlight) return false;
      inFlight = true;
      update({ pending: true, error: null });
      try {
        const result = await client.deleteDocument(target.documentId);
        const note = result.note.trim();
        inFlight = false;
        update({
          target: null,
          pending: false,
          notice: `Deleted \u201C${target.title}\u201D. ${note || DELETED_FALLBACK_NOTICE}`,
          removedIds: [...state.removedIds, target.documentId],
        });
        onDeleted?.();
        return true;
      } catch (error) {
        inFlight = false;
        update({ pending: false, error: safeMessageFor(error) });
        return false;
      }
    },
  };
}
