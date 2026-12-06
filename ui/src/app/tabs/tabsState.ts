import { createMemoryRouter } from "react-router";
import { peekHeldTabs } from "@/lib/tabStore";
import { HOME_PATH } from "../navigation";
import { tabRoutes } from "../routes";

/** At most this many tabs are open at once (ticket #4958). */
export const MAX_TABS = 10;

export type TabRouter = ReturnType<typeof createMemoryRouter>;

/** One tab: its own router keeps its page, filters and typed input while another tab shows. */
export interface Tab {
  id: string;
  router: TabRouter;
}

export interface TabsState {
  tabs: Tab[];
  activeId: string;
}

let lastTabNumber = 0;

export function createTab(path: string): Tab {
  lastTabNumber += 1;
  return {
    id: `tab-${lastTabNumber}`,
    router: createMemoryRouter(tabRoutes, { initialEntries: [path] }),
  };
}

/** The page a tab shows now, as path, query and hash. */
export function tabPath({ router }: Tab): string {
  const { pathname, search, hash } = router.state.location;
  return `${pathname}${search}${hash}`;
}

/**
 * The tabs kept through a lock for this person, else one tab on `firstPath`. Reads only, as it
 * runs while rendering; the frame empties the store afterwards (`useTabs`).
 */
export function initialState(userId: string, firstPath: string): TabsState {
  const held = peekHeldTabs(userId);
  const tabs = (held?.paths ?? [firstPath]).map(createTab);
  const active = tabs[held?.active ?? 0] ?? (tabs[0] as Tab);
  return { tabs, activeId: active.id };
}

/** `tab` inserted right after the tab `after`, or at the end, and shown. */
export function withTab({ tabs }: TabsState, tab: Tab, after?: string): TabsState {
  const next = tabs.findIndex((other) => other.id === after) + 1;
  const index = next > 0 ? next : tabs.length;
  return { tabs: [...tabs.slice(0, index), tab, ...tabs.slice(index)], activeId: tab.id };
}

/**
 * The tabs without `ids`. When the shown tab goes, the tab that took its place is shown, else
 * the last one; when none is left, a new tab on the start page, so the window has a page.
 */
export function withoutTabs({ tabs, activeId }: TabsState, ids: ReadonlySet<string>): TabsState {
  const kept = tabs.filter((tab) => !ids.has(tab.id));
  if (kept.length === 0) {
    const fresh = createTab(HOME_PATH);
    return { tabs: [fresh], activeId: fresh.id };
  }
  if (!ids.has(activeId)) return { tabs: kept, activeId };
  const shown = tabs.findIndex((tab) => tab.id === activeId);
  const before = tabs.slice(0, shown).filter((tab) => !ids.has(tab.id)).length;
  return { tabs: kept, activeId: (kept[before] ?? (kept.at(-1) as Tab)).id };
}

/**
 * `id` moved to the gap `slot`, counted in tabs before the gap (0 is before the first tab, the
 * tab count is after the last). The shown tab stays shown; an unknown `id` changes nothing.
 */
export function withMoved(state: TabsState, id: string, slot: number): TabsState {
  const from = state.tabs.findIndex((tab) => tab.id === id);
  const moving = state.tabs[from];
  if (!moving) return state;
  const rest = state.tabs.filter((tab) => tab.id !== id);
  const to = Math.min(Math.max(slot > from ? slot - 1 : slot, 0), rest.length);
  if (to === from) return state;
  return { ...state, tabs: [...rest.slice(0, to), moving, ...rest.slice(to)] };
}
