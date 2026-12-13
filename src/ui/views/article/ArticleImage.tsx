"use client";

import Image from "next/image";
import { useState } from "react";
import { ContentImage } from "@/ui/components/data-display/ContentImage";

type ImageShape = "wide" | "portrait" | "regular";

function imageShape(width?: number | null, height?: number | null): ImageShape {
  if (!width || !height || width <= 0 || height <= 0) return "regular";
  const ratio = width / height;
  return ratio >= 1.6 ? "wide" : ratio < 1 ? "portrait" : "regular";
}

export function ArticleImage({ src, alt, width, height, fallbackWidth, fallbackHeight, sizes, className, cover = false }: {
  src: string;
  alt: string;
  width?: number | null;
  height?: number | null;
  fallbackWidth: number;
  fallbackHeight: number;
  sizes: string;
  className?: string;
  cover?: boolean;
}) {
  const [loaded, setLoaded] = useState<{ src: string; shape: ImageShape } | null>(null);
  const ImageComponent = cover ? ContentImage : Image;
  return <ImageComponent
    src={src}
    alt={alt}
    width={width && width > 0 ? width : fallbackWidth}
    height={height && height > 0 ? height : fallbackHeight}
    sizes={sizes}
    className={`article-reading-image${className ? ` ${className}` : ""}`}
    data-shape={loaded?.src === src ? loaded.shape : imageShape(width, height)}
    referrerPolicy="no-referrer"
    unoptimized
    onLoad={({ currentTarget }) => {
      setLoaded({ src, shape: imageShape(currentTarget.naturalWidth, currentTarget.naturalHeight) });
    }}
  />;
}
