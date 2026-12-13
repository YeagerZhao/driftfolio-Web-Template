"use client";

import Image, { type ImageProps } from "next/image";
import { useState } from "react";
import { contentImageOptions } from "@/lib/content-image-source";

/** Keep unavailable CMS covers from exposing broken-image text in card layouts. */
export function ContentImage({ src, alt, onError, referrerPolicy = "no-referrer", ...props }: ImageProps) {
  const [failedSource, setFailedSource] = useState<ImageProps["src"] | null>(null);
  if (failedSource === src) {
    return (
      <span className="content-image-fallback" role="img" aria-label={alt}>
        <svg width="32" height="32" viewBox="0 0 32 32" fill="none" aria-hidden="true">
          <rect x="3" y="3" width="26" height="26" rx="5" stroke="currentColor" />
          <circle cx="11" cy="11" r="3" stroke="currentColor" />
          <path d="m4 25 8-8 5 5 5-9 7 12" stroke="currentColor" />
        </svg>
      </span>
    );
  }
  return <Image {...props} {...contentImageOptions({ src, loader: props.loader, unoptimized: props.unoptimized })} src={src} alt={alt} referrerPolicy={referrerPolicy} onError={(event) => {
    setFailedSource(src);
    onError?.(event);
  }} />;
}
