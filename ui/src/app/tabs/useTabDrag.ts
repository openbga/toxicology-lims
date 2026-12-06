import { type PointerEvent, type RefObject, useEffect, useRef, useState } from "react";
import type { TabsApi } from "./useTabs";

/** The pointer must move this far (pixels) before a press on a tab becomes a drag. */
const DRAG_THRESHOLD = 4;

/** Where a dragged tab would land: beside the tab at `index`, on its `side`. */
interface DropMarker {
  index: number;
  side: "before" | "after";
}

interface Press {
  id: string;
  pointerId: number;
  startX: number;
  /** The gap the tab would drop in, counted in tabs before it; null until the drag starts. */
  slot: number | null;
}

/** The gap under the pointer: the number of tabs whose middle is left of it. */
function slotAt(bar: HTMLElement, x: number): number {
  return [...bar.querySelectorAll('[role="tab"]')].filter((tab) => {
    const box = tab.getBoundingClientRect();
    return x > box.left + box.width / 2;
  }).length;
}

/**
 * Dragging a tab along the bar with the pointer (ticket #5085). A press that moves further
 * than a few pixels drags; `marker` says where the tab would drop, and letting go moves it
 * there. Escape or a cancelled pointer drops it where it was. A drag ends with a click, which
 * `consumeClick` swallows so the drag does not also select a tab. Pointer events rather than
 * the browser's drag and drop, which the desktop window does not pass on every system; the
 * keyboard moves tabs from the tab menu and with Ctrl+Shift+Page Up and Page Down.
 */
export function useTabDrag(tabs: TabsApi, bar: RefObject<HTMLElement | null>) {
  const press = useRef<Press | null>(null);
  const swallowClick = useRef(false);
  const [dragging, setDragging] = useState<{ id: string; slot: number } | null>(null);

  function stop() {
    press.current = null;
    setDragging(null);
  }

  // Synchronizes with the Escape key while a drag is going, which lives outside React.
  useEffect(() => {
    if (!dragging) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      press.current = null;
      setDragging(null);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [dragging]);

  const from = dragging ? tabs.tabs.findIndex((tab) => tab.id === dragging.id) : -1;
  const isMove = dragging !== null && dragging.slot !== from && dragging.slot !== from + 1;
  let marker: DropMarker | null = null;
  if (dragging && isMove) {
    marker =
      dragging.slot < tabs.tabs.length
        ? { index: dragging.slot, side: "before" }
        : { index: dragging.slot - 1, side: "after" };
  }

  return {
    draggedId: dragging?.id ?? null,
    marker,
    /** True once after a drag ended: the click that follows it is not a selection. */
    consumeClick: () => {
      const swallow = swallowClick.current;
      swallowClick.current = false;
      return swallow;
    },
    /** Handlers for the tab `id`. */
    handlers: (id: string) => ({
      onPointerDown: (event: PointerEvent<HTMLElement>) => {
        const onClose = (event.target as Element).closest("[data-close]");
        if (event.button !== 0 || !event.isPrimary || onClose) return;
        press.current = { id, pointerId: event.pointerId, startX: event.clientX, slot: null };
      },
      onPointerMove: (event: PointerEvent<HTMLElement>) => {
        const current = press.current;
        const element = bar.current;
        if (!current || !element || current.pointerId !== event.pointerId) return;
        if (current.slot === null) {
          if (Math.abs(event.clientX - current.startX) < DRAG_THRESHOLD) return;
          event.currentTarget.setPointerCapture(event.pointerId);
        }
        current.slot = slotAt(element, event.clientX);
        setDragging({ id: current.id, slot: current.slot });
      },
      onPointerUp: (event: PointerEvent<HTMLElement>) => {
        const current = press.current;
        if (!current || current.pointerId !== event.pointerId) return;
        if (current.slot !== null) {
          swallowClick.current = true;
          // The click, if one follows, comes straight after this event.
          setTimeout(() => {
            swallowClick.current = false;
          }, 0);
          tabs.reorder(current.id, current.slot);
        }
        stop();
      },
      onPointerCancel: stop,
    }),
  };
}
