"use client";

import * as React from "react";
import { Camera, FolderOpen, Images } from "lucide-react";

import { Button } from "@/components/ui/button";
import type { UploadPolicy } from "@/features/documents/upload/upload-policy";
import { cn } from "@/lib/utils";

export interface ComposerActionsProps {
  readonly policy: UploadPolicy;
  /** True for coarse pointers only; the camera input is not rendered otherwise. */
  readonly showCamera: boolean;
  readonly onFiles: (files: readonly File[]) => void;
  readonly className?: string;
}

/**
 * The button paths into the file queue. Each button opens a visually hidden,
 * labelled file input, so choosing files never depends on drag and drop.
 */
function ComposerActions({
  className,
  onFiles,
  policy,
  showCamera,
}: ComposerActionsProps) {
  const filesRef = React.useRef<HTMLInputElement>(null);
  const cameraRef = React.useRef<HTMLInputElement>(null);
  const galleryRef = React.useRef<HTMLInputElement>(null);

  function handleChange(event: React.ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    // Copy first: clearing the value empties the live FileList.
    const files = Array.from(input.files ?? []);
    // Clearing lets the same file be chosen again after it was removed.
    input.value = "";

    if (files.length > 0) {
      onFiles(files);
    }
  }

  return (
    <div
      className={cn("flex flex-wrap items-center justify-center gap-2", className)}
      data-slot="composer-actions"
    >
      <Button
        className="h-11"
        onClick={() => filesRef.current?.click()}
        type="button"
      >
        <FolderOpen aria-hidden="true" className="h-4 w-4" />
        Choose files
      </Button>
      {showCamera ? (
        <Button
          className="h-11"
          onClick={() => cameraRef.current?.click()}
          type="button"
          variant="secondary"
        >
          <Camera aria-hidden="true" className="h-4 w-4" />
          Take a photo
        </Button>
      ) : null}
      <Button
        className="h-11"
        onClick={() => galleryRef.current?.click()}
        type="button"
        variant="secondary"
      >
        <Images aria-hidden="true" className="h-4 w-4" />
        Choose photos
      </Button>

      <input
        accept={policy.acceptAttribute}
        aria-label="Choose files to upload"
        className="sr-only"
        data-input="files"
        multiple
        onChange={handleChange}
        ref={filesRef}
        tabIndex={-1}
        type="file"
      />
      {showCamera ? (
        <input
          accept={policy.imageAcceptAttribute}
          aria-label="Take a photo of a document"
          capture="environment"
          className="sr-only"
          data-input="camera"
          onChange={handleChange}
          ref={cameraRef}
          tabIndex={-1}
          type="file"
        />
      ) : null}
      <input
        accept={policy.imageAcceptAttribute}
        aria-label="Choose photos from your gallery"
        className="sr-only"
        data-input="gallery"
        multiple
        onChange={handleChange}
        ref={galleryRef}
        tabIndex={-1}
        type="file"
      />
    </div>
  );
}

export { ComposerActions };
