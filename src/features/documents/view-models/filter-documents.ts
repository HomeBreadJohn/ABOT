import {
  CATEGORY_LABELS,
  categoryFilterValue,
  type VaultQuery,
} from "@/features/documents/schemas/vault-query";
import type { DocumentListItem } from "@/features/documents/types";
import {
  DOCUMENT_STATUS_VIEWS,
  type DocumentStatus,
  type VaultStatusGroup,
} from "@/features/documents/view-models/document-status";

export function getVaultStatusGroup(status: DocumentStatus): VaultStatusGroup {
  return DOCUMENT_STATUS_VIEWS[status].group;
}

/** Fold accents and case without changing the original display values. */
export function foldSearchText(value: string): string {
  return value.normalize("NFKD").replace(/\p{M}/gu, "").toLocaleLowerCase("en");
}

/** The category words a person can search for, including the unsorted label. */
function categorySearchLabel(document: DocumentListItem): string {
  const category = categoryFilterValue(document.category);
  return category === "all" || category === "unsorted"
    ? "Not yet sorted"
    : CATEGORY_LABELS[category];
}

/** Search covers only text the row shows: the title and the category. */
function matchesSearch(document: DocumentListItem, query: VaultQuery): boolean {
  const terms = foldSearchText(query.q).split(/\s+/u).filter(Boolean);
  if (terms.length === 0) {
    return true;
  }
  const text = foldSearchText(
    `${document.title} ${categorySearchLabel(document)}`,
  );
  return terms.every((term) => text.includes(term));
}

function matchesCategory(
  document: DocumentListItem,
  category: VaultQuery["category"],
): boolean {
  return (
    category === "all" || categoryFilterValue(document.category) === category
  );
}

/** The group comes from the lifecycle alone, never from `needsAttention`. */
function matchesStatus(
  document: DocumentListItem,
  status: VaultQuery["status"],
): boolean {
  return (
    status === "all" || getVaultStatusGroup(document.lifecycle) === status
  );
}

function compareText(left: string, right: string): number {
  if (left < right) {
    return -1;
  }
  return left > right ? 1 : 0;
}

/** Instants compare by time; values that are not instants fall back to text. */
function compareInstants(left: string, right: string): number {
  const leftTime = Date.parse(left);
  const rightTime = Date.parse(right);
  if (
    Number.isFinite(leftTime) &&
    Number.isFinite(rightTime) &&
    leftTime !== rightTime
  ) {
    return leftTime - rightTime;
  }
  return Number.isFinite(leftTime) && Number.isFinite(rightTime)
    ? 0
    : compareText(left, right);
}

function byNewest(left: DocumentListItem, right: DocumentListItem): number {
  return (
    compareInstants(right.createdAt, left.createdAt) ||
    compareText(left.documentId, right.documentId)
  );
}

function byOldest(left: DocumentListItem, right: DocumentListItem): number {
  return (
    compareInstants(left.createdAt, right.createdAt) ||
    compareText(left.documentId, right.documentId)
  );
}

/** Soonest deadline first, documents without a deadline last, then newest. */
function byNextDeadline(
  left: DocumentListItem,
  right: DocumentListItem,
): number {
  if (left.nextDeadline === null && right.nextDeadline !== null) {
    return 1;
  }
  if (left.nextDeadline !== null && right.nextDeadline === null) {
    return -1;
  }
  if (left.nextDeadline !== null && right.nextDeadline !== null) {
    const byDeadline = compareInstants(left.nextDeadline, right.nextDeadline);
    if (byDeadline !== 0) {
      return byDeadline;
    }
  }
  return byNewest(left, right);
}

function byTitle(left: DocumentListItem, right: DocumentListItem): number {
  return (
    left.title.localeCompare(right.title, "en", {
      sensitivity: "base",
      numeric: true,
    }) || compareText(left.documentId, right.documentId)
  );
}

/**
 * Applies the vault's independent filters, then the chosen sort.
 *
 * `recommended` (the default) does not reorder: `listDocuments` already puts
 * needs-attention first, then the nearest deadline, then the newest, and that
 * order is kept as received. Every other sort is total, with the document id
 * as the final tie-breaker.
 */
export function filterAndSortDocuments(
  documents: readonly DocumentListItem[],
  query: VaultQuery,
): DocumentListItem[] {
  const visible = documents.filter(
    (document) =>
      matchesSearch(document, query) &&
      matchesCategory(document, query.category) &&
      matchesStatus(document, query.status),
  );

  switch (query.sort) {
    case "recommended":
      return visible;
    case "newest":
      return visible.sort(byNewest);
    case "oldest":
      return visible.sort(byOldest);
    case "next_date":
      return visible.sort(byNextDeadline);
    case "title":
      return visible.sort(byTitle);
  }
}
