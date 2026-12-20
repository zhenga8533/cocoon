/** Something kept in step across devices: the newest copy of it wins. */
export interface Synced {
  /** When it last changed, in ms since the epoch. */
  updatedAt: number;
}

/** Items by id, and when each removed one was removed, so a removal reaches other devices. */
export interface SyncState<T extends Synced> {
  items: Record<string, T>;
  removed: Record<string, number>;
}

/**
 * Two devices' copies merged: for each id the newest change wins, whether that is an edit or a
 * removal (a removal at the same moment as an edit wins). Merging is order-free and repeatable,
 * so merging a merge again changes nothing.
 */
export function mergeSynced<T extends Synced>(a: SyncState<T>, b: SyncState<T>): SyncState<T> {
  const items: Record<string, T> = {};
  const removed: Record<string, number> = {};
  const ids = new Set([
    ...Object.keys(a.items),
    ...Object.keys(b.items),
    ...Object.keys(a.removed),
    ...Object.keys(b.removed),
  ]);
  for (const id of ids) {
    const x = a.items[id];
    const y = b.items[id];
    // Ties go to the copy that sorts later as JSON, so both sides pick the same one.
    const item =
      x && y
        ? x.updatedAt !== y.updatedAt
          ? x.updatedAt > y.updatedAt
            ? x
            : y
          : JSON.stringify(x) >= JSON.stringify(y)
            ? x
            : y
        : (x ?? y);
    const removedAt = Math.max(a.removed[id] ?? -1, b.removed[id] ?? -1);
    if (item && item.updatedAt > removedAt) items[id] = item;
    else if (removedAt >= 0) removed[id] = removedAt;
  }
  return { items, removed };
}

/** Removals older than `maxAge` ms dropped: every device has long since seen them. */
export function pruneRemoved<T extends Synced>(
  state: SyncState<T>,
  maxAge: number,
  now: number,
): SyncState<T> {
  const removed = Object.fromEntries(
    Object.entries(state.removed).filter(([, at]) => at >= now - maxAge),
  );
  return { items: state.items, removed };
}
