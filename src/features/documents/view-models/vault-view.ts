import {
  DEFAULT_VAULT_SORT,
  type VaultQuery,
} from "@/features/documents/schemas/vault-query";
import type { DocumentListItem } from "@/features/documents/types";
import {
  toDocumentCardView,
  type DocumentCardView,
} from "@/features/documents/view-models/document-card";
import { filterAndSortDocuments } from "@/features/documents/view-models/filter-documents";

export type VaultEmptyVariant = "no-documents" | "no-matches";

export interface VaultView {
  readonly rows: readonly DocumentCardView[];
  /** Every document the user owns, before filters. */
  readonly totalCount: number;
  /** Set when there is nothing to list. */
  readonly empty: VaultEmptyVariant | null;
  /** True when any search, filter or non-default sort is applied. */
  readonly filtered: boolean;
}

export function isDefaultVaultQuery(query: VaultQuery): boolean {
  return (
    query.q === "" &&
    query.category === "all" &&
    query.status === "all" &&
    query.sort === DEFAULT_VAULT_SORT
  );
}

/** Filters, sorts and presents the owner's list for the vault page. */
export function buildVaultView(
  documents: readonly DocumentListItem[],
  query: VaultQuery,
): VaultView {
  const rows = filterAndSortDocuments(documents, query).map((document) =>
    toDocumentCardView(document),
  );
  const filtered = !isDefaultVaultQuery(query);

  return {
    rows,
    totalCount: documents.length,
    empty:
      rows.length > 0
        ? null
        : documents.length === 0
          ? "no-documents"
          : "no-matches",
    filtered,
  };
}
