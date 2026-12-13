// Aliyun OSS realtime image processing helper.
// Adds `?x-oss-process=image/resize,p_<N>/format,webp/quality,q_<Q>` so the
// browser pays for only the size it needs. OSS holds one full-resolution
// watermarked master per photo and derives every browser-facing variant on
// the fly.
//
// Non-OSS URLs (Bilibili / YouTube CDN, Unsplash, etc.) pass through unchanged.

export type OssPreset = "thumb" | "preview" | "full";


/** Width-based variants for responsive cards; no second Next.js image proxy. */
export function ossSizedImage(url: string, width: number) {
  if (!isOssUrl(url)) return url;
  const parsed = new URL(url);
  parsed.searchParams.set("x-oss-process", `image/resize,w_${Math.max(1, Math.round(width))},limit_1/format,webp/quality,q_78`);
  return parsed.toString();
}

// Percentage-based resize: keeps the aspect ratio AND scales relative to the
// source's own dimensions. A 5000×1500 panorama and a 4000×3000 frame both
// end up at the same fraction of themselves, so visual density stays even
// across mixed aspect ratios.
// "full" intentionally has no entry: the lightbox should serve the OSS master
// untouched (no resize, no re-encoding, no quality drop) so the visible image
// matches the original byte-for-byte. ossThumb() short-circuits when preset
// is "full" and returns the URL unchanged.
const PRESETS: Record<Exclude<OssPreset, "full">, { percent: number; quality: number }> = {
  // List / grid covers — 25% of source, q=70 → ~50KB typical
  thumb: { percent: 25, quality: 70 },
  // In-album photo (not fullscreen yet) — 40% of source, q=78 → ~200KB typical
  preview: { percent: 40, quality: 78 },
};

export type OssThumbOpts = {
  preset?: OssPreset;
  /** Resize percentage 1-100 (relative to source dimensions). */
  percent?: number;
  /** JPEG/WebP quality 0-100. */
  quality?: number;
  /**
   * Output format. Default "webp" (~30% smaller than JPEG). Use "jpg" to force
   * JPEG. "auto" leaves the source encoding alone.
   */
  format?: "webp" | "jpg" | "auto" | null;
};

const OSS_HOST_PATTERN = /(?:^|\.)(aliyuncs\.com)$/;

function isOssUrl(url: string): boolean {
  try {
    return OSS_HOST_PATTERN.test(new URL(url).hostname);
  } catch {
    return false;
  }
}

function resolveOpts(opts: OssThumbOpts): {
  percent?: number;
  quality?: number;
  format?: OssThumbOpts["format"];
} {
  const preset =
    opts.preset && opts.preset !== "full" ? PRESETS[opts.preset] : null;
  return {
    percent: opts.percent ?? preset?.percent,
    quality: opts.quality ?? preset?.quality,
    format: opts.format,
  };
}

/**
 * Build an OSS realtime-processed URL. Resizes by PERCENTAGE of the source's
 * own dimensions (p_<N>, 1-100), so panoramas, portraits and squares all
 * scale proportionally.
 *
 * Examples:
 *   ossThumb(url, { preset: "thumb" })      // 25% + webp q70 (~50KB)
 *   ossThumb(url, { preset: "preview" })    // 40% + webp q78 (~200KB)
 *   ossThumb(url, { preset: "full" })       // returns master URL untouched
 *   ossThumb(url, { percent: 50, quality: 80 })
 */
export function ossThumb(url: string | null | undefined, opts: OssThumbOpts = {}): string {
  if (!url) return "";
  if (!isOssUrl(url)) return url;
  // "full" preset = original master, byte-for-byte. No resize, no re-encode.
  if (opts.preset === "full" && opts.percent === undefined) return url;

  const { percent, quality, format } = resolveOpts(opts);
  if (!percent) return url;

  // Clamp 1..100 (OSS accepts 1..1000 but >100 would upscale — never useful here).
  const p = Math.max(1, Math.min(100, Math.round(percent)));

  const ops: string[] = [`resize,p_${p}`];
  if (format && format !== "auto") {
    ops.push(`format,${format}`);
  } else if (format !== "auto") {
    ops.push("format,webp");
  }
  ops.push(`quality,q_${quality ?? 80}`);

  const separator = url.includes("?") ? "&" : "?";
  return `${url}${separator}x-oss-process=image/${ops.join("/")}`;
}

export type OssDisplayTier = "grid" | "panorama" | "detail" | "viewer";

/** Display derivatives are independent of the legacy, untouched `full` URL. */
export const OSS_DISPLAY_POLICIES = {
  grid: { quality: 72, longEdge: 1280, pixels: 1_500_000, widths: [320, 480, 640, 800, 960, 1280] },
  panorama: { quality: 72, longEdge: 2560, pixels: 1_500_000, widths: [640, 960, 1280, 1600, 1920, 2560] },
  detail: { quality: 82, longEdge: 2560, pixels: 4_000_000, widths: [640, 960, 1280, 1600, 1920, 2560] },
  viewer: { quality: 88, longEdge: 3840, pixels: 8_000_000, widths: [1280, 1600, 1920, 2560, 3200, 3840] },
} as const;

export interface OssDisplayOptions {
  width?: number | null;
  height?: number | null;
  /** Actual CSS media box; contain-fit is applied before the DPR cap. */
  displayWidth?: number;
  displayHeight?: number;
  dpr?: number;
}

export interface OssDisplaySource {
  src: string;
  srcSet?: string;
  width?: number;
  height?: number;
}

function positiveDimension(value: number | null | undefined): number | undefined {
  return typeof value === "number" && Number.isFinite(value) && value > 0
    ? Math.max(1, Math.floor(value)) : undefined;
}

/** Always derive once from the supplied public master, never from decoded L1/L2 bytes.
 * Non-OSS/provider URLs keep their existing access and hot-link semantics.
 * Caller-owned signatures must be generated server-side; this helper does not sign URLs.
 */
export function supportsOssDisplay(url: string): boolean {
  if (!url || !isOssUrl(url)) return false;
  const master = new URL(url);
  // Do not invalidate signed URLs or remove an author-owned watermark/style pipeline.
  if (["Signature", "OSSAccessKeyId", "x-oss-signature"].some(key => master.searchParams.has(key))) return false;
  const existing = master.searchParams.get("x-oss-process");
  return !existing || /^image\/resize,[^/]+\/format,(?:webp|jpg)\/quality,[qQ]_\d+$/.test(existing);
}

export function ossDisplaySource(url: string, tier: OssDisplayTier, options: OssDisplayOptions = {}): OssDisplaySource {
  if (!supportsOssDisplay(url)) return { src: url };
  const policy = OSS_DISPLAY_POLICIES[tier];
  const sourceWidth = positiveDimension(options.width);
  const sourceHeight = positiveDimension(options.height);
  const boxWidth = positiveDimension(options.displayWidth);
  const boxHeight = positiveDimension(options.displayHeight);
  const dpr = Math.max(1, Math.min(2, Number.isFinite(options.dpr) ? options.dpr! : 2));
  const makeUrl = (width: number, height?: number) => {
    const parsed = new URL(url);
    const size = height ? `m_lfit,w_${width},h_${height}` : `w_${width}`;
    parsed.searchParams.set("x-oss-process", `image/resize,${size},limit_1/format,webp/quality,Q_${policy.quality}`);
    return parsed.toString();
  };
  if (!sourceWidth || !sourceHeight) {
    // Unknown aspect ratio: a bounded box, not invented source dimensions/srcset descriptors.
    let width = Math.min(policy.longEdge, boxWidth ? boxWidth * dpr : Math.sqrt(policy.pixels));
    let height = Math.min(policy.longEdge, boxHeight ? boxHeight * dpr : Math.sqrt(policy.pixels));
    const scale = Math.min(1, Math.sqrt(policy.pixels / (width * height)));
    width = Math.max(1, Math.floor(width * scale));
    height = Math.max(1, Math.floor(height * scale));
    return { src: makeUrl(width, height) };
  }
  const scale = Math.min(
    1,
    policy.longEdge / Math.max(sourceWidth, sourceHeight),
    Math.sqrt(policy.pixels / (sourceWidth * sourceHeight)),
    boxWidth || boxHeight ? Math.min(boxWidth ? boxWidth / sourceWidth : Infinity, boxHeight ? boxHeight / sourceHeight : Infinity) * dpr : 1,
  );
  if (sourceWidth * scale < 1 || sourceHeight * scale < 1) {
    return { src: makeUrl(Math.max(1, Math.floor(sourceWidth * scale)), Math.max(1, Math.floor(sourceHeight * scale))) };
  }
  let maximumWidth = Math.max(1, Math.floor(sourceWidth * scale));
  while (maximumWidth > 1 && maximumWidth * Math.round(maximumWidth * sourceHeight / sourceWidth) > policy.pixels) maximumWidth--;
  const widths: number[] = policy.widths.filter(width => width <= maximumWidth && width * Math.round(width * sourceHeight / sourceWidth) <= policy.pixels);
  if (!widths.length) widths.push(maximumWidth);
  const variants = widths.map(width => ({ width, height: Math.max(1, Math.round(width * sourceHeight / sourceWidth)), src: makeUrl(width) }));
  const largest = variants[variants.length - 1];
  return { ...largest, srcSet: variants.map(variant => `${variant.src} ${variant.width}w`).join(", ") };
}
