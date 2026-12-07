import { type ReactNode, useEffect, useLayoutEffect, useRef } from "react";
import styles from "./TabBar.module.css";
import type { TabRouter } from "./tabsState";

/** What a tab's page reports about itself, for the tab's title and tooltip. */
export interface TabLabel {
  /** The page's heading. */
  title: string;
  /** What the tab's tooltip says: the title, and for a record page its list and record. */
  tip: string;
}

/** The label of the page in `element`: a record page has a breadcrumb of its list and record. */
function tabLabel(element: HTMLElement): TabLabel {
  const title = element.querySelector("h1")?.textContent?.trim() ?? "";
  const crumbs = [...element.querySelectorAll('nav[aria-label="Breadcrumb"] li')].map(
    (crumb) => crumb.textContent?.trim() ?? "",
  );
  const [list, record] = [crumbs[0], crumbs.at(-1)];
  return { title, tip: crumbs.length > 1 && list && record ? `${list} – ${record}` : title };
}

/**
 * One tab's page. A tab that is not shown stays mounted but hidden, so its filters and typed
 * input stay; its scroll position is put back when it is shown again. The panel reports the
 * page's label, which names the tab.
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
  onTitle: (id: string, label: TabLabel) => void;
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
    const sync = () => onTitle(id, tabLabel(element));
    // The first label is read now, so a new tab is named at once; later changes are read at
    // most once per frame, however many nodes the page changes.
    let frame = 0;
    const later = () => {
      if (frame === 0) {
        frame = requestAnimationFrame(() => {
          frame = 0;
          sync();
        });
      }
    };
    sync();
    const observer = new MutationObserver(later);
    observer.observe(element, { childList: true, subtree: true, characterData: true });
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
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
