import { createContext, useContext, useEffect, useMemo, useSyncExternalStore } from "react";
import { call } from "./ipc";

/** The id of the application tab a page is shown in; null outside the tabs. */
export const TabIdContext = createContext<string | null>(null);

interface UnsavedForm {
  name: string;
  tabId: string | null;
}

/** The open full-page forms with unsaved input, in the order they began. */
const unsaved = new Map<symbol, UnsavedForm>();
const listeners = new Set<() => void>();

function publish() {
  for (const listener of listeners) listener();
  // Shell state only: the close warning names these forms (ticket #4585). If the shell cannot
  // hear it, closing behaves as before.
  call("set_unsaved_forms", { forms: unsavedFormNames() }).catch(() => undefined);
}

/** The page names of the forms that would lose input now, such as `["New order"]`. */
export function unsavedFormNames(): string[] {
  return [...new Set([...unsaved.values()].map((form) => form.name))];
}

/**
 * Lists the form as unsaved while `when` holds, for the sign-out and close warnings, and marks
 * its tab. Used by `UnsavedChangesGuard`; leaving the page or saving removes it.
 */
export function useUnsavedForm(name: string, when: boolean) {
  const tabId = useContext(TabIdContext);
  useEffect(() => {
    if (!when) return;
    const key = Symbol(name);
    unsaved.set(key, { name, tabId });
    publish();
    return () => {
      unsaved.delete(key);
      publish();
    };
  }, [name, tabId, when]);
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

// The ids joined into one string, so the snapshot is stable until the set changes.
const unsavedTabKey = () =>
  [...new Set([...unsaved.values()].flatMap((form) => (form.tabId ? [form.tabId] : [])))]
    .sort()
    .join(",");

/** The ids of the tabs that have a form with unsaved input (the dot on the tab, #4958). */
export function useTabsWithUnsavedInput(): ReadonlySet<string> {
  const key = useSyncExternalStore(subscribe, unsavedTabKey, () => "");
  return useMemo(() => new Set(key === "" ? [] : key.split(",")), [key]);
}
