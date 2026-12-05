import Link from "next/link";
import { Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { StatusPill } from "@/components/ui/status-pill";
import type { DocumentCardView } from "@/features/documents/view-models";

function Fact({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="min-w-0">
      <dt className="text-caption text-ink-subtle mb-1.5 font-medium tracking-wide uppercase">
        {label}
      </dt>
      <dd className="text-body-sm text-ink-muted m-0">{children}</dd>
    </div>
  );
}

/**
 * One vault row. The title is the single link to the document; its `::after`
 * stretches the link over the whole card, and the delete button sits above it.
 * Shows only what the list API returns: nothing about pages, file size or
 * progress is available here, so nothing is shown.
 */
function DocumentRow({
  view,
  onDelete,
}: {
  view: DocumentCardView;
  /** Opens the delete confirmation. Omit to render the row without it. */
  onDelete?: (view: DocumentCardView, trigger: HTMLElement) => void;
}) {
  return (
    <li className="group bg-surface border-hairline shadow-soft ease-standard hover:border-strong hover:bg-surface-hover hover:shadow-raised has-[a:focus-visible]:ring-brand-600 relative rounded-xl border transition-[background-color,border-color,box-shadow] duration-150 has-[a:focus-visible]:ring-2 has-[a:focus-visible]:ring-offset-2">
      <div className="grid gap-4 px-4 py-4 sm:px-5 sm:py-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-body text-ink min-w-0 font-semibold break-words sm:text-lg">
              <Link
                href={view.href}
                className="group-hover:text-accent-ink rounded-sm outline-none after:absolute after:inset-0 after:rounded-xl after:content-['']"
              >
                {view.title}
              </Link>
            </h2>
            <p className="text-body-sm text-ink-muted mt-1">
              {view.category.label}
              <span aria-hidden="true"> &middot; </span>
              <span className="sr-only">, </span>
              <span className="text-ink-subtle">
                Added{" "}
                <time dateTime={view.uploadedAt.iso}>
                  {view.uploadedAt.label}
                </time>
              </span>
            </p>
          </div>
          {onDelete ? (
            <Button
              type="button"
              variant="ghost"
              className="relative z-10 min-h-11 min-w-11 shrink-0"
              aria-label={`Delete ${view.title}`}
              onClick={(event) => onDelete(view, event.currentTarget)}
            >
              <Trash2 aria-hidden="true" className="h-4 w-4" />
              <span className="hidden sm:inline">Delete</span>
            </Button>
          ) : null}
        </div>

        <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Fact label="Processing">
            <StatusPill
              tone={view.status.tone}
              label={view.status.label}
              title={view.status.description}
            />
          </Fact>
          <Fact label="Analysis">
            <StatusPill
              tone={view.analysis.tone}
              label={view.analysis.label}
              title={view.analysis.description}
            />
          </Fact>
          <Fact label="Next deadline">
            {view.nextDeadline ? (
              <>
                <time dateTime={view.nextDeadline.iso}>
                  {view.nextDeadline.label}
                </time>{" "}
                <span className="text-ink-subtle">Manila time</span>
              </>
            ) : (
              "None set"
            )}
          </Fact>
          {view.failureReason || view.needsAttention ? (
            <Fact label={view.failureReason ? "What happened" : "Attention"}>
              {view.failureReason ?? "Needs your attention"}
            </Fact>
          ) : null}
        </dl>
      </div>
    </li>
  );
}

export { DocumentRow };
