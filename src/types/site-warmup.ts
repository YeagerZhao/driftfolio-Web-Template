import type { Locale } from "./content";

/** A browser image request, not a declaration that its bytes are decoded. */
export interface WarmupImageSource {
  src: string;
  srcSet?: string;
  sizes?: string;
  /** Skip the request when this CSS media query does not match. */
  media?: string;
  referrerPolicy: "no-referrer";
}

export type SiteWarmupPageKey = "home" | "blog" | "product" | "journey" | "about";

export interface SiteWarmupPage {
  key: SiteWarmupPageKey;
  href: string;
  /** Only the server facade/manifest completed. This is NOT Router Cache readiness. */
  status: "ready" | "error";
  images: WarmupImageSource[];
  /** Bounded real first-screen/first-batch text for unicode-range font loading. */
  fontText: string;
  error?: { code: "content_unavailable" };
}

export interface SiteWarmupManifest {
  schemaVersion: "1";
  locale: Locale;
  /** CSS viewport width used for the gallery's bounded L1 source selection. */
  viewportWidth: number;
  pages: SiteWarmupPage[];
}
