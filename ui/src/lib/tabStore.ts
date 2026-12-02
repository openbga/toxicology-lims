/**
 * The tab list kept across a lock (ticket #4958). Locking unmounts the signed-in frame, so the
 * frame leaves its tabs here as it goes; the lock screen holds them, and the same person's
 * frame takes them back after Unlock. Signing out, or another person signing in, drops them.
 * Only the pages' paths are kept, never what was typed on them.
 */
export interface SavedTabs {
  userId: string;
  /** Each tab's page, as path, query and hash. */
  paths: string[];
  /** The index in `paths` of the tab that was shown. */
  active: number;
}

let leftBehind: SavedTabs | null = null;
let held: SavedTabs | null = null;

/** The frame is going away: remember its tabs until it is known whether the session locked. */
export function leaveTabs(tabs: SavedTabs) {
  leftBehind = tabs;
}

/** The session is locked: keep the tabs the frame left. */
export function holdTabsForLock() {
  held = leftBehind;
  leftBehind = null;
}

/**
 * The tabs kept through a lock for this person; null for anyone else or after sign-out. Only
 * reads, so a render may call it more than once; the frame empties the store with
 * `dropHeldTabs` once it has them.
 */
export function peekHeldTabs(userId: string): SavedTabs | null {
  return held !== null && held.userId === userId && held.paths.length > 0 ? held : null;
}

/** Nothing is kept: the session ended, or the frame has taken its tabs back. */
export function dropHeldTabs() {
  held = null;
  leftBehind = null;
}
