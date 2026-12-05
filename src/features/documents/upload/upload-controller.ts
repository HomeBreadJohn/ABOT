/**
 * Framework-free upload orchestration. It drives the queue reducer with the
 * real API (register, byte PUT, complete, delete) through injected seams, so
 * success, partial failure, retry, removal and concurrency can be tested with
 * a fake api client and a fake transport. `useUploadQueue` only binds it to
 * React.
 *
 * Per file: registerDocument -> PUT bytes to the signed URL (honest byte
 * progress) -> completeUpload. A file is "received" only after completeUpload
 * succeeds. Nothing here claims that reading or analysis has started.
 */
import {
  completeUpload,
  deleteDocument,
  registerDocument,
} from "@/lib/api-client";

import {
  classifyApiFailure,
  classifyStorageFailure,
  type UploadFailureCode,
} from "./upload-errors";
import {
  sniffMimeType,
  validateFileForUpload,
  type FileRejectionReason,
} from "./upload-helpers";
import type { UploadPolicy } from "./upload-policy";
import {
  canRemoveItem,
  createUploadQueueState,
  uploadQueueReducer,
  type UploadItem,
  type UploadQueueEvent,
  type UploadQueueState,
} from "./upload-queue";
import { putWithProgress, type XhrUploadResult } from "./xhr-transport";

/** At most this many files are in flight (register, transfer or confirm). */
export const MAX_CONCURRENT_TRANSFERS = 3;

/** Storage signed upload URLs last 2 hours; reuse them for less than that. */
export const SIGNED_URL_REUSE_MS = 100 * 60 * 1000;

const SNIFF_BYTES = 16;

/** The three document calls the queue needs. Tests pass fakes. */
export interface UploadApi {
  registerDocument: typeof registerDocument;
  completeUpload: typeof completeUpload;
  deleteDocument: typeof deleteDocument;
}

export const defaultUploadApi: UploadApi = {
  registerDocument,
  completeUpload,
  deleteDocument,
};

export type UploadTransport = (
  url: string,
  file: File,
  onProgress: (loaded: number, total: number | null) => void,
  signal: AbortSignal,
  contentType?: string,
) => Promise<XhrUploadResult>;

/** Reads the leading bytes of a file for an early content check. */
export type FileHeaderReader = (file: File) => Promise<Uint8Array | null>;

async function readFileHeader(file: File): Promise<Uint8Array | null> {
  try {
    return new Uint8Array(await file.slice(0, SNIFF_BYTES).arrayBuffer());
  } catch {
    // An unreadable file cannot be checked here; the server still validates.
    return null;
  }
}

export interface UploadBatchSummary {
  /** Items that have reached `done`, oldest first. */
  readonly receivedDocumentIds: readonly string[];
  /** Items currently in the `failed` phase. */
  readonly failedCount: number;
}

export interface UploadControllerState {
  readonly items: readonly UploadItem[];
  /** Text for the polite live region. */
  readonly announcement: string;
  /** Items waiting for the Upload button. */
  readonly queuedCount: number;
  /** True while any file is scheduled or has a request in flight. */
  readonly isBusy: boolean;
}

export interface UploadControllerDeps {
  readonly policy: UploadPolicy;
  readonly api?: UploadApi;
  readonly transport?: UploadTransport;
  readonly readHeader?: FileHeaderReader;
  readonly now?: () => number;
  readonly createId?: () => string;
  /** Called once each time all scheduled work has settled. */
  readonly onSettled?: (summary: UploadBatchSummary) => void;
}

export interface UploadController {
  getState(): UploadControllerState;
  subscribe(listener: () => void): () => void;
  /** Validates and queues files. Resolves once every file has been added. */
  addFiles(files: FileList | readonly File[]): Promise<void>;
  /** Starts every queued file. */
  start(): void;
  /** Retries one failed, retryable file. */
  retry(itemId: string): void;
  /** Removes a file; unfinished registered uploads are deleted server-side. */
  remove(itemId: string): void;
  /** Resolves when no file is scheduled or in flight. */
  whenIdle(): Promise<void>;
  /** While false, `onSettled` is not called. Transfers still finish. */
  setActive(active: boolean): void;
  /** Replaces the settle handler, for example when the router changes. */
  setOnSettled(handler: ((summary: UploadBatchSummary) => void) | undefined): void;
}

function fingerprintOf(file: File): string {
  return `${file.name}:${file.size}:${file.lastModified}`;
}

export function createUploadController(
  deps: UploadControllerDeps,
): UploadController {
  const { policy } = deps;
  const api = deps.api ?? defaultUploadApi;
  const transport = deps.transport ?? putWithProgress;
  const readHeader = deps.readHeader ?? readFileHeader;
  const now = deps.now ?? Date.now;
  const createId = deps.createId ?? (() => globalThis.crypto.randomUUID());

  let queue: UploadQueueState = createUploadQueueState(policy);
  let announcement = "";
  let snapshot = buildSnapshot();
  const listeners = new Set<() => void>();

  const controllers = new Map<string, AbortController>();
  /** Items whose signed URL was refused; a retry must register again. */
  const ticketRejected = new Set<string>();
  /** Item ids waiting for a slot, in order. */
  const pending: string[] = [];
  /** Item ids that are pending or running. */
  const scheduled = new Set<string>();
  let running = 0;
  let active = true;
  let onSettled = deps.onSettled;
  let idleWaiters: Array<() => void> = [];
  let addTail: Promise<void> = Promise.resolve();

  function buildSnapshot(): UploadControllerState {
    return {
      items: queue.items,
      announcement,
      queuedCount: queue.items.filter((item) => item.phase.kind === "queued")
        .length,
      isBusy:
        scheduled.size > 0 ||
        queue.items.some((item) =>
          ["preparing", "uploading", "finalizing"].includes(item.phase.kind),
        ),
    };
  }

  function emit(): void {
    snapshot = buildSnapshot();
    for (const listener of Array.from(listeners)) {
      listener();
    }
  }

  function dispatch(event: UploadQueueEvent): void {
    const next = uploadQueueReducer(queue, event);
    if (next !== queue) {
      queue = next;
      emit();
    }
  }

  function announce(message: string): void {
    announcement = message;
    emit();
  }

  function find(itemId: string): UploadItem | undefined {
    return queue.items.find((item) => item.id === itemId);
  }

  function summary(): UploadBatchSummary {
    return {
      receivedDocumentIds: queue.items.flatMap((item) =>
        item.phase.kind === "done" ? [item.phase.documentId] : [],
      ),
      failedCount: queue.items.filter((item) => item.phase.kind === "failed")
        .length,
    };
  }

  function fail(
    itemId: string,
    step: "prepare" | "upload" | "finalize",
    failure: { code: UploadFailureCode; retryable: boolean },
  ): void {
    dispatch({
      type: "FAIL",
      itemId,
      step,
      code: failure.code,
      retryable: failure.retryable,
    });
  }

  async function register(item: UploadItem): Promise<void> {
    if (!item.mimeType) {
      fail(item.id, "prepare", { code: "INVALID_REQUEST", retryable: false });
      return;
    }

    let response: Awaited<ReturnType<UploadApi["registerDocument"]>>;
    try {
      response = await api.registerDocument({
        originalFilename: item.displayName,
        mimeType: item.mimeType,
        fileSize: item.file.size,
      });
    } catch (error) {
      fail(item.id, "prepare", classifyApiFailure(error));
      return;
    }

    dispatch({
      type: "PREPARED",
      itemId: item.id,
      prepared: {
        documentId: response.documentId,
        uploadUrl: response.uploadUrl,
        expiresAt: now() + SIGNED_URL_REUSE_MS,
      },
    });
  }

  async function transfer(item: UploadItem): Promise<void> {
    const prepared = item.prepared;
    if (!prepared) {
      fail(item.id, "upload", { code: "INTERNAL_ERROR", retryable: true });
      return;
    }

    const abort = new AbortController();
    controllers.set(item.id, abort);
    announce(`${item.displayName}: uploading.`);

    let result: XhrUploadResult;
    try {
      result = await transport(
        prepared.uploadUrl,
        item.file,
        (loaded, total) =>
          dispatch({ type: "PROGRESS", itemId: item.id, loaded, total }),
        abort.signal,
        item.mimeType ?? undefined,
      );
    } catch {
      result = { ok: false, status: null, reason: "network" };
    } finally {
      controllers.delete(item.id);
    }

    if (result.ok) {
      dispatch({ type: "UPLOADED", itemId: item.id });
      return;
    }

    if (result.reason === "aborted") {
      // The file was removed while uploading; remove() owns the cleanup.
      return;
    }

    // 409: Storage already holds this object, so an earlier attempt landed.
    if (result.status === 409) {
      dispatch({ type: "UPLOADED", itemId: item.id });
      return;
    }

    const failure = classifyStorageFailure(result.reason, result.status);
    if (failure.ticketRejected) {
      ticketRejected.add(item.id);
    }
    fail(item.id, "upload", failure);
  }

  async function confirm(item: UploadItem): Promise<void> {
    const prepared = item.prepared;
    if (!prepared) {
      fail(item.id, "finalize", { code: "INTERNAL_ERROR", retryable: true });
      return;
    }

    let response: Awaited<ReturnType<UploadApi["completeUpload"]>>;
    try {
      response = await api.completeUpload(prepared.documentId);
    } catch (error) {
      fail(item.id, "finalize", classifyApiFailure(error));
      return;
    }

    if (response.lifecycle === "AWAITING_UPLOAD") {
      // The server has not accepted the bytes, so the document is not received.
      fail(item.id, "finalize", { code: "NOT_READY", retryable: true });
      return;
    }

    dispatch({
      type: "FINALIZED",
      itemId: item.id,
      documentId: prepared.documentId,
    });
    announce(`${item.displayName}: Document received.`);
  }

  /** Advances one file until it is done, failed, removed or rejected. */
  async function run(itemId: string): Promise<void> {
    for (;;) {
      const item = find(itemId);
      if (!item) {
        return;
      }

      const before = item.phase;
      switch (before.kind) {
        case "queued":
          dispatch({ type: "START", itemId });
          break;
        case "preparing":
          await register(item);
          break;
        case "uploading":
          await transfer(item);
          break;
        case "finalizing":
          await confirm(item);
          break;
        default:
          return;
      }

      // A step that changed nothing (for example an aborted transfer) ends the run.
      if (find(itemId)?.phase === before) {
        return;
      }
    }
  }

  function settleIfIdle(): void {
    if (running > 0 || pending.length > 0) {
      return;
    }

    const result = summary();
    const received = result.receivedDocumentIds.length;
    announcement =
      result.failedCount > 0
        ? `${received} received, ${result.failedCount} need attention.`
        : `${received} ${received === 1 ? "document" : "documents"} received.`;
    emit();

    const waiters = idleWaiters;
    idleWaiters = [];
    for (const resolve of waiters) {
      resolve();
    }
    if (active) {
      onSettled?.(result);
    }
  }

  function pump(): void {
    while (running < MAX_CONCURRENT_TRANSFERS && pending.length > 0) {
      const itemId = pending.shift() as string;
      running += 1;
      void run(itemId)
        .catch(() => {
          const item = find(itemId);
          const step =
            item?.phase.kind === "preparing"
              ? "prepare"
              : item?.phase.kind === "uploading"
                ? "upload"
                : item?.phase.kind === "finalizing"
                  ? "finalize"
                  : null;
          if (step) {
            fail(itemId, step, { code: "INTERNAL_ERROR", retryable: true });
          }
        })
        .finally(() => {
          running -= 1;
          scheduled.delete(itemId);
          pump();
          settleIfIdle();
        });
    }
  }

  function schedule(itemIds: readonly string[]): void {
    for (const itemId of itemIds) {
      if (!scheduled.has(itemId)) {
        scheduled.add(itemId);
        pending.push(itemId);
      }
    }
    emit();
    pump();
  }

  async function buildItem(file: File): Promise<UploadItem> {
    const validation = validateFileForUpload(
      { name: file.name, type: file.type, size: file.size },
      policy,
    );
    const base = {
      id: createId(),
      file,
      fingerprint: fingerprintOf(file),
      prepared: null,
    };

    if (!validation.ok) {
      return {
        ...base,
        displayName: file.name || "document",
        mimeType: null,
        phase: { kind: "rejected", reason: validation.reason },
      };
    }

    // Early content check: the first bytes must match the declared type.
    const header = await readHeader(file);
    const mismatch: FileRejectionReason | null =
      header && sniffMimeType(header) !== validation.mimeType
        ? "CONTENT_MISMATCH"
        : null;

    return {
      ...base,
      displayName: validation.originalFilename,
      mimeType: mismatch ? null : validation.mimeType,
      phase: mismatch
        ? { kind: "rejected", reason: mismatch }
        : { kind: "queued" },
    };
  }

  function deleteQuietly(documentId: string): void {
    // Best effort: the vault stays correct even if cleanup fails.
    void Promise.resolve()
      .then(() => api.deleteDocument(documentId))
      .catch(() => undefined);
  }

  return {
    getState: () => snapshot,

    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },

    addFiles(files) {
      const list = Array.from(files);
      // Chained so rapid selections keep their order for duplicate and cap checks.
      addTail = addTail
        .then(async () => {
          for (const file of list) {
            dispatch({ type: "ADD", item: await buildItem(file) });
          }
        })
        .catch(() => undefined);
      return addTail;
    },

    start() {
      schedule(
        queue.items
          .filter((item) => item.phase.kind === "queued")
          .map((item) => item.id),
      );
    },

    retry(itemId) {
      const item = find(itemId);
      if (
        !item ||
        item.phase.kind !== "failed" ||
        !item.phase.retryable ||
        scheduled.has(itemId)
      ) {
        return;
      }

      const old = item.prepared;
      const ticketValid =
        item.phase.step === "upload" &&
        old !== null &&
        old.expiresAt > now() &&
        !ticketRejected.has(itemId);

      // Registering again would leave the first document behind; remove it.
      if (item.phase.step === "upload" && !ticketValid && old) {
        deleteQuietly(old.documentId);
      }

      ticketRejected.delete(itemId);
      dispatch({ type: "RETRY", itemId, ticketValid });
      schedule([itemId]);
    },

    remove(itemId) {
      const item = find(itemId);
      if (!item || !canRemoveItem(item.phase)) {
        return;
      }

      controllers.get(itemId)?.abort();
      controllers.delete(itemId);
      ticketRejected.delete(itemId);
      const pendingIndex = pending.indexOf(itemId);
      if (pendingIndex >= 0) {
        pending.splice(pendingIndex, 1);
        scheduled.delete(itemId);
      }

      dispatch({ type: "REMOVE", itemId });
      announcement = `${item.displayName} removed from the upload list.`;
      emit();

      // A registered upload that never finished leaves a row behind. Finished
      // documents stay in the vault; removing their chip only tidies the list.
      if (item.prepared && item.phase.kind !== "done") {
        deleteQuietly(item.prepared.documentId);
      }
    },

    whenIdle() {
      if (running === 0 && pending.length === 0) {
        return Promise.resolve();
      }
      return new Promise<void>((resolve) => {
        idleWaiters.push(resolve);
      });
    },

    setActive(next) {
      active = next;
    },

    setOnSettled(handler) {
      onSettled = handler;
    },
  };
}
