import type { Metadata } from "next";
import { LockKeyhole } from "lucide-react";

import { PageHeader } from "@/components/shared/page-header";
import { UploadComposer } from "@/features/documents/components/upload-composer";
import { LIFECYCLE_UPLOAD_POLICY } from "@/features/documents/upload/upload-policy";

export const metadata: Metadata = {
  title: "Upload documents",
};

/**
 * Focused upload screen. It reads no request data, so it prerenders; the
 * composer is a Client Component that talks to the app's API directly.
 */
export default function NewDocumentPage() {
  const policy = LIFECYCLE_UPLOAD_POLICY;

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        title="Upload documents"
        description={`Add a PDF or a photo of a document. We accept ${policy.formatsLabel} files up to ${policy.maxSizeLabel} each, and up to ${policy.maxFilesPerBatch} files at a time.`}
      />

      <UploadComposer policy={policy} />

      <aside
        aria-labelledby="upload-privacy-heading"
        className="mt-8 flex gap-3 rounded-xl border border-ink-200 bg-surface p-4 text-sm text-ink-600"
      >
        <LockKeyhole
          aria-hidden="true"
          className="mt-0.5 h-5 w-5 shrink-0 text-ink-600"
          strokeWidth={1.75}
        />
        <div>
          <h2
            className="font-medium text-ink-950"
            id="upload-privacy-heading"
          >
            Your documents stay private
          </h2>
          <p className="mt-1">
            Files are stored in your private account, and only you can open
            them unless you choose to share one. After an upload is received,
            the document is sent to our reading service so its text can be
            extracted. You can delete a document from your vault at any time,
            but the reading service&apos;s copy can&apos;t be deleted through
            the app.
          </p>
        </div>
      </aside>
    </div>
  );
}
