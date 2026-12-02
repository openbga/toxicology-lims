import { type RefObject, useLayoutEffect, useRef } from "react";

const APP_NAME = "OpenBGA Toxicology LIMS";

/** The heading of the tab that is shown; the other tabs' pages stay in the DOM, hidden. */
const SHOWN_HEADING = '[role="tabpanel"]:not([hidden]) h1';

/**
 * Keeps the window title equal to the shown tab's page `h1` and, after each navigation or
 * change of tab (`place` names the tab and its path), moves focus to that heading (WCAG 2.2
 * SC 2.4.2, 2.4.3), unless the new screen already put focus in itself (a scan field, for
 * example). The first screen shown leaves focus alone, also behind a
 * redirect. The heading can arrive after the route, once the screen's data has loaded, so the
 * region is observed.
 */
export function usePageHeading(region: RefObject<HTMLElement | null>, place: string) {
  // The path whose heading was last shown; null until the first screen appears.
  const shownPath = useRef<string | null>(null);
  // A layout effect, so the previous screen's observer stops in the same commit, before it can
  // see the next screen's heading.
  useLayoutEffect(() => {
    const element = region.current;
    if (!element) return;
    let focusPending = shownPath.current !== null && shownPath.current !== place;
    // Within one tab the old page is still shown when this effect runs, so its heading is not
    // the one to focus; the new page's heading is a different element. Another tab's page is
    // already the shown one.
    const sameTab = shownPath.current?.split(":")[0] === place.split(":")[0];
    const before = sameTab ? element.querySelector<HTMLHeadingElement>(SHOWN_HEADING) : null;
    const sync = () => {
      const heading = element.querySelector<HTMLHeadingElement>(SHOWN_HEADING);
      setTitle(heading);
      if (!heading) return;
      shownPath.current = place;
      if (focusPending && heading !== before) {
        focusPending = false;
        focusUnlessInside(element, heading);
      }
    };
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(element, { childList: true, subtree: true, characterData: true });
    return () => {
      observer.disconnect();
      document.title = APP_NAME;
    };
  }, [region, place]);
}

function setTitle(heading: HTMLHeadingElement | null) {
  const text = heading?.textContent?.trim();
  const title = text ? `${text} · ${APP_NAME}` : APP_NAME;
  if (document.title !== title) document.title = title;
}

function focusUnlessInside(region: HTMLElement, heading: HTMLHeadingElement) {
  if (region.contains(document.activeElement)) return;
  heading.tabIndex = -1;
  heading.focus();
}
