export type VideoProvider = "bilibili" | "youtube" | "unknown";

export type VideoEmbed = {
  provider: VideoProvider;
  embedUrl: string | null;
  watchUrl: string;
};

const BILI_BV_PATTERN = /(?:bilibili\.com\/video\/|^\/)(BV[a-zA-Z0-9]+)/;
const BILI_AV_PATTERN = /(?:bilibili\.com\/video\/|^\/)av(\d+)/i;
const YT_PATTERN = /(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|embed\/|v\/|shorts\/))([a-zA-Z0-9_-]{11})/;

export function parseBilibiliId(url: string): { bvid?: string; aid?: string } | null {
  if (!url) return null;
  const bv = url.match(BILI_BV_PATTERN);
  if (bv) return { bvid: bv[1] };
  const av = url.match(BILI_AV_PATTERN);
  if (av) return { aid: av[1] };
  return null;
}

export function parseYouTubeId(url: string): string | null {
  if (!url) return null;
  const match = url.match(YT_PATTERN);
  return match?.[1] ?? null;
}

export function resolveVideoEmbed(url: string | null | undefined): VideoEmbed {
  const watchUrl = url || "";
  if (!watchUrl) return { provider: "unknown", embedUrl: null, watchUrl };

  if (/bilibili\.com|b23\.tv/.test(watchUrl)) {
    const ids = parseBilibiliId(watchUrl);
    if (!ids) return { provider: "bilibili", embedUrl: null, watchUrl };
    const param = ids.bvid ? `bvid=${ids.bvid}` : `aid=${ids.aid}`;
    return {
      provider: "bilibili",
      embedUrl: `https://player.bilibili.com/player.html?${param}&autoplay=0&high_quality=1&danmaku=0`,
      watchUrl,
    };
  }

  if (/youtube\.com|youtu\.be/.test(watchUrl)) {
    const id = parseYouTubeId(watchUrl);
    if (!id) return { provider: "youtube", embedUrl: null, watchUrl };
    return {
      provider: "youtube",
      embedUrl: `https://www.youtube.com/embed/${id}`,
      watchUrl,
    };
  }

  return { provider: "unknown", embedUrl: null, watchUrl };
}
