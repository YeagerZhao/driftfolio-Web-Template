import { getImageProps, type ImageLoader, type ImageProps } from "next/image";
import { ossSizedImage } from "./oss-image";

/** The exact loader used by ContentImage and the server warmup descriptors. */
const ossContentImageLoader: ImageLoader = ({ src, width }) => ossSizedImage(src, width);

export function contentImageOptions({ src, loader, unoptimized }: Pick<ImageProps, "src" | "loader" | "unoptimized">) {
  const responsiveOss = typeof src === "string" && ossSizedImage(src, 640) !== src;
  return { unoptimized: responsiveOss ? false : unoptimized, loader: responsiveOss ? ossContentImageLoader : loader };
}

/** Use Next's public generator; do not reproduce its deviceSizes/srcset rules. */
export function contentImageSource(props: ImageProps): { src: string; srcSet?: string; sizes?: string } {
  const { props: image } = getImageProps({ ...props, ...contentImageOptions(props) });
  return { src: image.src, ...(image.srcSet ? { srcSet: image.srcSet } : {}), ...(image.sizes ? { sizes: image.sizes } : {}) };
}
