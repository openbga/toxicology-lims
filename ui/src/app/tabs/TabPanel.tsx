import { type ReactNode, useEffect, useLayoutEffect, useRef } from "react";
import styles from "./TabBar.module.css";
import type { TabRouter } from "./tabsState";

/**
 * One tab's page. A tab that is not shown stays mounted but hidden, so its filters and typed
 * input stay; its scroll position is put back when it is shown again. The panel reports the
 * page's heading, which names the tab.
 */
export function TabPanel({
  id,
  router,
  isActive,
  onTitle,
  children,
}: {
  id: string;
  /** The tab's router, ended when the panel goes, whether the tab closed or the frame left. */
  router: TabRouter;
  isActive: boolean;
  onTitle: (id: string, title: string) => void;
  children: ReactNode;
}) {
  const panel = useRef<HTMLDivElement>(null);
  const scrolledTo = useRef(0);
  // Synchronizes with the router's own life: it ends once the page it ran has unmounted. The
  // development build unmounts and mounts a page again at once, which must not end its router,
  // so the end waits until the panel is known to be gone.
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      queueMicrotask(() => {
        if (!mounted.current) router.dispose();
      });
    };
  }, [router]);
  // Hiding a panel resets its scroll offset, so the last offset the person scrolled to is kept.
  useLayoutEffect(() => {
    if (isActive && panel.current) panel.current.scrollTop = scrolledTo.current;
  }, [isActive]);
  // Synchronizes with the page's heading, which changes as the screen loads and navigates.
  useLayoutEffect(() => {
    const element = panel.current;
    if (!element) return;
    const sync = () => onTitle(id, element.querySelector("h1")?.textContent?.trim() ?? "");
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(element, { childList: true, subtree: true, characterData: true });
    return () => observer.disconnect();
  }, [id, onTitle]);
  return (
    <div
      ref={panel}
      role="tabpanel"
      id={`${id}-panel`}
      aria-labelledby={`${id}-tab`}
      hidden={!isActive}
      className={styles.panel}
      onScroll={(event) => {
        if (isActive) scrolledTo.current = event.currentTarget.scrollTop;
      }}
    >
      {children}
    </div>
  );
}
