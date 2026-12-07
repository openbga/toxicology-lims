import { type RefObject, useEffect, useRef, useState } from "react";
import { useToast } from "@/components/Toast";
import { dropHeldTabs, leaveTabs } from "@/lib/tabStore";
import { useTabsWithUnsavedInput } from "@/lib/unsavedForms";
import { HOME_PATH } from "../navigation";
import {
  createTab,
  initialState,
  MAX_TABS,
  type Tab,
  type TabsState,
  tabPath,
  withMoved,
  withoutTabs,
  withTab,
} from "./tabsState";

// The frame unmounts on lock and on sign-out; the tab list waits there until the lock is
// known. Synchronizes with the frame's life, which lives outside the tabs.
function useLeaveTabs(userId: string, latest: RefObject<TabsState>) {
  useEffect(
    () => () => {
      const { tabs, activeId } = latest.current;
      const active = tabs.findIndex((tab) => tab.id === activeId);
      leaveTabs({ userId, paths: tabs.map(tabPath), active: Math.max(0, active) });
    },
    [userId, latest],
  );
}

/**
 * The open tabs and what can be done with them: open, duplicate, close, reorder and move
 * between them.
 * Closing a tab with unsaved input waits for the person's answer (`pendingClose`). `firstPath`
 * is the page the first tab opens on, when no tabs were kept through a lock.
 */
export function useTabs(userId: string, firstPath: string) {
  const toast = useToast();
  const withUnsavedInput = useTabsWithUnsavedInput();
  const [state, setState] = useState(() => initialState(userId, firstPath));
  // The last tab move, for the assistive-technology announcement; `count` tells equal moves apart.
  const [moved, setMoved] = useState<{ id: string; position: number; count: number } | null>(null);
  const [pendingClose, setPendingClose] = useState<readonly string[] | null>(null);
  // The latest state for event handlers and the unmount, which run outside a render.
  const latest = useRef(state);
  latest.current = state;

  useLeaveTabs(userId, latest);
  // The tabs kept through a lock are now this frame's. Synchronizes with the store, outside React.
  useEffect(() => dropHeldTabs(), []);

  function commit(next: TabsState) {
    latest.current = next;
    setState(next);
  }

  function open(path: string, after?: string) {
    if (latest.current.tabs.length >= MAX_TABS) {
      toast.show({
        tone: "info",
        title: `At most ${MAX_TABS} tabs`,
        description: "Close a tab to open another.",
      });
      return;
    }
    commit(withTab(latest.current, createTab(path), after));
  }

  function remove(ids: ReadonlySet<string>) {
    commit(withoutTabs(latest.current, ids));
  }

  function requestClose(ids: readonly string[]) {
    if (ids.length === 0) return;
    if (ids.some((id) => withUnsavedInput.has(id))) setPendingClose(ids);
    else remove(new Set(ids));
  }

  /** Moves tab `id` to the gap `slot` (tabs before it) and announces its new place. */
  function reorder(id: string, slot: number) {
    const next = withMoved(latest.current, id, slot);
    if (next === latest.current) return;
    commit(next);
    const position = next.tabs.findIndex((tab) => tab.id === id) + 1;
    setMoved((last) => ({ id, position, count: (last?.count ?? 0) + 1 }));
  }

  const { tabs, activeId } = state;
  const idsWhere = (keep: (index: number) => boolean) =>
    tabs.flatMap((tab, index) => (keep(index) ? [tab.id] : []));
  const indexOf = (id: string) => tabs.findIndex((tab) => tab.id === id);
  return {
    tabs,
    activeId,
    activeTab: tabs.find((tab) => tab.id === activeId) ?? (tabs[0] as Tab),
    isFull: tabs.length >= MAX_TABS,
    withUnsavedInput,
    pendingClose,
    moved,
    activate: (id: string) => commit({ tabs, activeId: id }),
    /** Opens a page in a new tab right after tab `after`, or at the end, and shows it. */
    open,
    /** A new tab on the start page, at the end. */
    openStartPage: () => open(HOME_PATH),
    duplicate: (id: string) => {
      const source = tabs.find((tab) => tab.id === id);
      if (source) open(tabPath(source), id);
    },
    close: (id: string) => requestClose([id]),
    closeOthers: (id: string) => requestClose(idsWhere((index) => index !== indexOf(id))),
    closeToRight: (id: string) => requestClose(idsWhere((index) => index > indexOf(id))),
    /** Shows the next tab (1) or the previous one (-1), wrapping around. */
    move: (by: 1 | -1) => {
      const next = tabs[(indexOf(activeId) + by + tabs.length) % tabs.length];
      if (next) commit({ tabs, activeId: next.id });
    },
    /** Moves tab `id` to the gap `slot`, counted in tabs before the gap. */
    reorder,
    /** Moves tab `id` one place left (-1) or right (1); the first and last tab stay. */
    shift: (id: string, by: 1 | -1) => {
      const index = indexOf(id);
      if (index >= 0 && index + by >= 0 && index + by < tabs.length) {
        reorder(id, by < 0 ? index - 1 : index + 2);
      }
    },
    confirmClose: () => {
      if (pendingClose) remove(new Set(pendingClose));
      setPendingClose(null);
    },
    cancelClose: () => setPendingClose(null),
  };
}

export type TabsApi = ReturnType<typeof useTabs>;
