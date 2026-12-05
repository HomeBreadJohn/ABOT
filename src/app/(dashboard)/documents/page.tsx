import type { Metadata } from "next";
import Link from "next/link";
import { redirect, unstable_rethrow } from "next/navigation";
import { FilePlus2 } from "lucide-react";
import { Suspense } from "react";

import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { RefreshButton } from "@/features/documents/components/refresh-button";
import { VaultDocuments } from "@/features/documents/components/vault-documents";
import { VaultEmptyState } from "@/features/documents/components/vault-empty-state";
import { VaultToolbar } from "@/features/documents/components/vault-toolbar";
import { parseVaultQuery } from "@/features/documents/schemas/vault-query";
import { buildVaultView } from "@/features/documents/view-models";
import {
  defaultVaultLoadDeps,
  loadVaultDocuments,
} from "@/features/documents/view-models/load-vault-documents";

export const metadata: Metadata = {
  title: "Documents",
};

type SearchParams = Promise<
  Record<string, string | string[] | undefined>
>;

export default function DocumentsPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader
        title="Documents"
        description="Everything you've added, with what needs your attention first."
      />
      <Suspense
        fallback={
          <p role="status" className="text-sm text-ink-500">
            Loading your documents…
          </p>
        }
      >
        <Vault searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Vault({ searchParams }: { searchParams: SearchParams }) {
  const query = parseVaultQuery(await searchParams);
  const result = await loadVaultDocuments(
    defaultVaultLoadDeps(unstable_rethrow),
  );

  if (result.status === "unauthenticated") {
    redirect("/login?reason=session-expired");
  }

  if (result.status === "error") {
    return (
      <div
        role="alert"
        className="rounded-xl border border-ink-200 bg-surface p-6 text-sm text-ink-600"
      >
        <p className="font-medium text-ink-950">
          We couldn&apos;t load your documents.
        </p>
        <p className="mt-1">Please try again in a moment.</p>
        <div className="mt-3">
          <RefreshButton />
        </div>
      </div>
    );
  }

  const view = buildVaultView(result.documents, query);

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <RefreshButton />
        <Button asChild>
          <Link href="/documents/new">
            <FilePlus2 aria-hidden="true" className="h-4 w-4" />
            Add a document
          </Link>
        </Button>
      </div>
      {view.totalCount > 0 ? <VaultToolbar query={query} /> : null}
      <VaultDocuments
        documents={view.rows}
        emptyState={<VaultEmptyState variant={view.empty ?? "no-documents"} />}
      />
    </>
  );
}
