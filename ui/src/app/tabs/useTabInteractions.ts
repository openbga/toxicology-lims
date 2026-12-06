import { useEffect, useRef, useState } from "react";
import type { MenuPoint } from "./PointMenu";
import type { TabsApi } from "./useTabs";

/** Ctrl+Shift+Page Up or Page Down: the shown tab moves left or right; false for any other key. */
function runMoveShortcut(event: KeyboardEvent, tabs: TabsApi): boolean {
  const key = event.key.toLowerCase();
  if (!event.ctrlKey || !event.shiftKey || (key !== "pageup" && key !== "pagedown")) return false;
  tabs.shift(tabs.activeId, key === "pageup" ? -1 : 1);
  return true;
}

/** Runs the tab shortcut the key press is, and says whether it was one. */
function runShortcut(event: KeyboardEvent, tabs: TabsApi): boolean {
  const key = event.key.toLowerCase();
  const command = (event.ctrlKey || event.metaKey) && !event.altKey;
  if (command && key === "t") tabs.openStartPage();
  else if (command && key === "w") tabs.close(tabs.activeId);
  else if (event.ctrlKey && key === "tab") tabs.move(event.shiftKey ? -1 : 1);
  else return runMoveShortcut(event, tabs);
  return true;
}

/**
 * Ctrl+T opens a tab on the start page, Ctrl+W closes the shown tab, Ctrl+Tab and
 * Ctrl+Shift+Tab move to the next and previous tab, and Ctrl+Shift+Page Up and Page Down move
 * the shown tab left and right (tickets #4958, #5085). Command (Cmd) works for
 * T and W on a Mac.
 */
export function useTabShortcuts(tabs: TabsApi) {
  const latest = useRef(tabs);
  latest.current = tabs;
  // Synchronizes with keys pressed anywhere in the window, which live outside React.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (runShortcut(event, latest.current)) event.preventDefault();
    };
    document.addEventListener("keydown", onKeyDown, true);
    return () => document.removeEventListener("keydown", onKeyDown, true);
  }, []);
}

/** The page an application link leads to, as path and query; null for any other link. */
function internalHref(target: EventTarget | null): string | null {
  const href = target instanceof Element ? target.closest("a[href]")?.getAttribute("href") : null;
  return href?.startsWith("/") && !href.startsWith("//") ? href : null;
}

/**
 * Opens an application link in a new tab on Ctrl+click (Cmd on a Mac) or middle click, and
 * offers Open in new tab on right click, in the frame and on every page (ticket #4958). A
 * normal click still opens the page in the shown tab. A right click on a grid cell is left to
 * the grid, whose row menu it opens. Returns the menu to show, with a way to close it.
 */
export function useLinkOpening(tabs: TabsApi) {
  const latest = useRef(tabs);
  latest.current = tabs;
  const [menu, setMenu] = useState<(MenuPoint & { href: string }) | null>(null);
  // Synchronizes with pointer events anywhere in the window, which live outside React.
  useEffect(() => {
    const openNew = (event: MouseEvent, href: string) => {
      event.preventDefault();
      event.stopPropagation();
      latest.current.open(href, latest.current.activeId);
    };
    const onClick = (event: MouseEvent) => {
      const href = internalHref(event.target);
      if (href && event.button === 0 && (event.ctrlKey || event.metaKey)) openNew(event, href);
    };
    const onAuxClick = (event: MouseEvent) => {
      const href = internalHref(event.target);
      if (href && event.button === 1) openNew(event, href);
    };
    // Keeps the middle button from starting the web view's scroll mode over a link.
    const onMouseDown = (event: MouseEvent) => {
      if (event.button === 1 && internalHref(event.target)) event.preventDefault();
    };
    const onContextMenu = (event: MouseEvent) => {
      const href = internalHref(event.target);
      if (!href || (event.target as Element).closest("[data-cell]")) return;
      event.preventDefault();
      setMenu({ href, x: event.clientX, y: event.clientY });
    };
    const handlers = {
      click: onClick,
      auxclick: onAuxClick,
      mousedown: onMouseDown,
      contextmenu: onContextMenu,
    };
    for (const [type, handler] of Object.entries(handlers)) {
      document.addEventListener(type, handler as EventListener, true);
    }
    return () => {
      for (const [type, handler] of Object.entries(handlers)) {
        document.removeEventListener(type, handler as EventListener, true);
      }
    };
  }, []);
  return { menu, closeMenu: () => setMenu(null) };
}
