import { type ReactNode, useMemo, useSyncExternalStore } from "react";
import { createPath, type Navigator, Router } from "react-router";
import { AriaLinks } from "@/lib/AriaRouter";
import type { TabRouter } from "./tabsState";

/** The page a tab shows now; changes whenever that tab navigates. */
export function useTabLocation(router: TabRouter) {
  return useSyncExternalStore(
    (listener) => router.subscribe(listener),
    () => router.state.location,
  );
}

/**
 * Lets the frame around the pages (top bar, navigation, banners, page help) use links, the
 * current location and `navigate` like any screen, for the tab that is shown: the frame's
 * links open their page in that tab. A router cannot sit inside another, so the frame and the
 * tabs' pages are siblings, each under its own router (ticket #4958).
 */
export function ChromeRouter({ router, children }: { router: TabRouter; children: ReactNode }) {
  const location = useTabLocation(router);
  const navigator = useMemo<Navigator>(
    () => ({
      createHref: (to) => (typeof to === "string" ? to : createPath(to)),
      go: (delta) => void router.navigate(delta),
      push: (to, state, options) => void router.navigate(to, { ...options, state }),
      replace: (to, state, options) =>
        void router.navigate(to, { ...options, state, replace: true }),
    }),
    [router],
  );
  return (
    <Router location={location} navigator={navigator}>
      <AriaLinks>{children}</AriaLinks>
    </Router>
  );
}
