import "server-only";

import { listDocuments } from "@/features/documents/services/document-queries";
import type { DocumentListItem } from "@/features/documents/types";
import { requireUser } from "@/lib/auth/require-user";
import { AppError } from "@/lib/http/app-error";

export type VaultLoadResult =
  | { readonly status: "ok"; readonly documents: readonly DocumentListItem[] }
  | { readonly status: "unauthenticated" }
  | { readonly status: "error" };

export interface VaultLoadDeps {
  requireUser(): Promise<{ userId: string }>;
  listDocuments(
    userId: string,
  ): Promise<{ documents: readonly DocumentListItem[] }>;
  /**
   * Re-throws errors that belong to Next.js itself (request-time API bailouts,
   * redirects). Injected so tests do not need the Next.js runtime.
   */
  rethrowFrameworkError(error: unknown): void;
}

/**
 * Loads the signed-in user's own documents. The user id comes from the
 * session through `requireUser`, never from the request. A missing session and
 * any other failure become a status, so the page can redirect or show fixed
 * safe copy. The error itself is not kept, logged or rendered.
 */
export async function loadVaultDocuments(
  deps: VaultLoadDeps,
): Promise<VaultLoadResult> {
  try {
    const { userId } = await deps.requireUser();
    const { documents } = await deps.listDocuments(userId);
    return { status: "ok", documents };
  } catch (error) {
    deps.rethrowFrameworkError(error);
    return error instanceof AppError && error.code === "UNAUTHENTICATED"
      ? { status: "unauthenticated" }
      : { status: "error" };
  }
}

/** The production dependencies for `loadVaultDocuments`. */
export function defaultVaultLoadDeps(
  rethrowFrameworkError: (error: unknown) => void,
): VaultLoadDeps {
  return { requireUser, listDocuments, rethrowFrameworkError };
}
