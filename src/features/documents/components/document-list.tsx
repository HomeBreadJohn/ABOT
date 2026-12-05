import type { DocumentCardView } from "@/features/documents/view-models";

import { DocumentRow } from "./document-row";

function DocumentList({
  documents,
  onDelete,
}: {
  documents: readonly DocumentCardView[];
  onDelete?: (view: DocumentCardView, trigger: HTMLElement) => void;
}) {
  return (
    <ul aria-label="Your documents" className="grid gap-3">
      {documents.map((document) => (
        <DocumentRow key={document.id} view={document} onDelete={onDelete} />
      ))}
    </ul>
  );
}

export { DocumentList };
