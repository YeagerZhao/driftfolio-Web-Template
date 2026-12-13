import type { GalleryMediaItem, GalleryMediaLocation, GalleryPage } from "@/types/journey-gallery";

type ViewerSlot = GalleryMediaItem | { mediaId: string } | null;
export type GalleryViewerWindow = {
  key: string;
  slots: readonly ViewerSlot[];
  index: number;
};

type RawPosition = Pick<GalleryMediaLocation, "position" | "previousMediaId" | "nextMediaId">;
const hasDto = (value: ViewerSlot): value is GalleryMediaItem => value !== null && "kind" in value;
const validId = (value: unknown): value is string => typeof value === "string" && value.length > 0;

function identity(location: GalleryMediaLocation): string | null {
  const { item, page, scope, position, total } = location;
  const q = page?.query;
  if (!q || !scope || !validId(item?.mediaId) || !Number.isSafeInteger(total) || total < 1 || !Number.isSafeInteger(position) || position < 0 || position >= total || !validId(scope.revision) || page.revision !== scope.revision || page.page?.total !== total || item.locale !== q.locale) return null;
  // A locator clears cursors. Preserve every query dimension that changes a
  // location/window, including limit, while ignoring URL-only layer/anchor data.
  return JSON.stringify([
    q.locale, q.fallback, q.q, q.kind, q.sort, q.month, q.albumId, q.limit,
    scope.month, scope.albumId, scope.revision, total,
  ]);
}

/** Query-local viewer data only. It neither changes the global masonry flow
 * nor requests JSON/images. Call accepts() before remembering a prefetch;
 * remember() itself is authoritative and may start a new scope/revision. */
export class GalleryViewerCache {
  private key: string | null = null;
  private total = 0;
  private scope: GalleryMediaLocation["scope"] | null = null;
  private slots: ViewerSlot[] = [];
  private positions = new Map<string, number>();
  private items = new Map<string, GalleryMediaItem>();
  private pages = new Map<string, GalleryPage>();
  private raw = new Map<string, RawPosition>();

  accepts(location: GalleryMediaLocation): boolean {
    return this.key !== null && identity(location) === this.key;
  }

  remember(location: GalleryMediaLocation): void {
    const key = identity(location);
    if (!key || !Array.isArray(location.page.items)) throw new Error("Invalid viewer location");
    const { item, position, total } = location;
    const current = location.page.items.findIndex(value => value.mediaId === item.mediaId);
    const start = position - current;
    if (current < 0 || start < 0 || start + location.page.items.length > total) throw new Error("Invalid viewer page position");
    const updates = new Map<number, Exclude<ViewerSlot, null>>();
    const plan = (index: number, value: Exclude<ViewerSlot, null>) => {
      const previous = updates.get(index);
      if (!validId(value.mediaId) || previous && previous.mediaId !== value.mediaId) throw new Error("Conflicting viewer positions");
      updates.set(index, previous && hasDto(previous) && !hasDto(value) ? previous : value);
    };
    location.page.items.forEach((value, index) => plan(start + index, value));
    plan(position, item);
    if (total === 1) {
      if (location.previousMediaId !== null || location.nextMediaId !== null) throw new Error("A singleton viewer cannot have neighbors");
    } else {
      if (!validId(location.previousMediaId) || !validId(location.nextMediaId)) throw new Error("Missing viewer neighbors");
      plan((position + total - 1) % total, { mediaId: location.previousMediaId });
      plan((position + 1) % total, { mediaId: location.nextMediaId });
    }
    const plannedIds = new Map<string, number>();
    for (const [index, value] of updates) {
      const previous = plannedIds.get(value.mediaId);
      if (previous !== undefined && previous !== index) throw new Error("Duplicate media in viewer positions");
      plannedIds.set(value.mediaId, index);
      if (this.key === key) {
        const known = this.slots[index], knownPosition = this.positions.get(value.mediaId);
        if (known && known.mediaId !== value.mediaId || knownPosition !== undefined && knownPosition !== index) throw new Error("Conflicting cached viewer positions");
      }
    }
    // Validate before clearing an active window or merging any partial page.
    if (this.key !== key) {
      this.key = key; this.total = total; this.scope = { ...location.scope };
      this.slots = Array.from({ length: total }, () => null);
      this.positions.clear(); this.items.clear(); this.pages.clear(); this.raw.clear();
    }
    for (const [index, value] of updates) {
      const known = this.slots[index];
      this.slots[index] = known && hasDto(known) && !hasDto(value) ? known : value;
      this.positions.set(value.mediaId, index);
      if (hasDto(value)) { this.items.set(value.mediaId, value); this.pages.set(value.mediaId, location.page); }
    }
    // Keep authoritative adjacency without retaining duplicated full page trees.
    this.raw.set(item.mediaId, { position, previousMediaId: location.previousMediaId, nextMediaId: location.nextMediaId });
  }

  peek(id: string): GalleryMediaLocation | null {
    const position = this.positions.get(id), item = this.items.get(id), page = this.pages.get(id);
    if (position === undefined || !item || !page || !this.scope) return null;
    const raw = this.raw.get(id);
    const previousMediaId = this.total === 1 ? null : raw?.previousMediaId ?? this.slots[(position + this.total - 1) % this.total]?.mediaId;
    const nextMediaId = this.total === 1 ? null : raw?.nextMediaId ?? this.slots[(position + 1) % this.total]?.mediaId;
    if (this.total > 1 && (!previousMediaId || !nextMediaId)) return null;
    return { item, page, position, total: this.total, previousMediaId: previousMediaId ?? null, nextMediaId: nextMediaId ?? null, scope: { ...this.scope } };
  }

  window(id: string): GalleryViewerWindow | null {
    const index = this.positions.get(id);
    return this.key !== null && index !== undefined ? { key: this.key, slots: Object.freeze([...this.slots]), index } : null;
  }

  missingNeighbors(id: string): string[] {
    const position = this.positions.get(id);
    if (position === undefined || this.total <= 1) return [];
    const missing = new Set<string>();
    for (const index of [(position + this.total - 1) % this.total, (position + 1) % this.total]) {
      const slot = this.slots[index];
      if (slot && (!hasDto(slot) || !this.peek(slot.mediaId))) missing.add(slot.mediaId);
    }
    return [...missing];
  }
}
