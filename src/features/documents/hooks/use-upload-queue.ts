"use client";

import * as React from "react";
import { useRouter } from "next/navigation";

import {
  destinationAfterBatch,
  type AfterBatchMode,
} from "@/features/documents/upload/after-batch";
import type { UploadPolicy } from "@/features/documents/upload/upload-policy";
import {
  createUploadController,
  type UploadApi,
  type UploadControllerState,
  type UploadTransport,
} from "@/features/documents/upload/upload-controller";

export interface UseUploadQueueOptions {
  /**
   * Where to go after a batch settles. `refresh` re-renders the current route
   * (dashboard use). `navigate` opens the received document, or the vault for
   * several, but only when every file succeeded.
   */
  readonly afterBatch?: AfterBatchMode;
  /** Injection points for tests. Default to the real API and XHR transport. */
  readonly api?: UploadApi;
  readonly transport?: UploadTransport;
}

export interface UseUploadQueueResult extends UploadControllerState {
  addFiles(files: FileList | readonly File[]): void;
  start(): void;
  retry(itemId: string): void;
  remove(itemId: string): void;
}

const INITIAL_STATE: UploadControllerState = {
  items: [],
  announcement: "",
  queuedCount: 0,
  isBusy: false,
};

/**
 * Binds the upload controller to React. The policy, api and transport are
 * read once. After the batch settles it calls `router.push` or
 * `router.refresh()` exactly once.
 */
export function useUploadQueue(
  policy: UploadPolicy,
  options: UseUploadQueueOptions = {},
): UseUploadQueueResult {
  const router = useRouter();
  const mode = options.afterBatch ?? "refresh";
  const [controller] = React.useState(() =>
    createUploadController({
      policy,
      api: options.api,
      transport: options.transport,
    }),
  );

  React.useEffect(() => {
    controller.setOnSettled((summary) => {
      const destination = destinationAfterBatch(mode, summary);
      if (destination) {
        router.push(destination);
      } else {
        router.refresh();
      }
    });
  }, [controller, mode, router]);
  // After unmount, transfers finish but the page no longer navigates or refreshes.
  React.useEffect(() => {
    controller.setActive(true);
    return () => controller.setActive(false);
  }, [controller]);

  const state = React.useSyncExternalStore(
    controller.subscribe,
    controller.getState,
    () => INITIAL_STATE,
  );

  // Leaving mid-transfer would drop the in-memory files, so ask first.
  React.useEffect(() => {
    if (!state.isBusy) {
      return;
    }

    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [state.isBusy]);

  return {
    ...state,
    addFiles: (files) => void controller.addFiles(files),
    start: controller.start,
    retry: controller.retry,
    remove: controller.remove,
  };
}
