import {
  type MouseEvent,
  type PointerEvent,
  type RefObject,
  useEffect,
  useRef,
  useState,
} from "react";
import type { TabsApi } from "./useTabs";

/** The pointer must move this far (pixels) before a press on a tab becomes a drag. */
const DRAG_THRESHOLD = 4;

interface Press {
  id: string;
  pointerId: number;
  startX: number;
  /** Set once the drag has started: the tabs' boxes as they were then, and the room to move. */
  box: {
    rects: DOMRect[];
    from: number;
    minDx: number;
    maxDx: number;
    /** The width a tab takes up in the bar: its own and the gap after it. */
    step: number;
  } | null;
  /** The latest place of the drag, kept here as well as in state: a release can come before React draws the last move. */
  latest: Dragging | null;
}

interface Dragging {
  id: string;
  /** How far the dragged tab has moved from its place, in pixels, kept inside the bar. */
  dx: number;
  /** The gap the tab would drop in, counted in tabs before it. */
  slot: number;
}

/** The boxes of every tab and the room the tab `from` has to move, measured at drag start. */
function measure(bar: HTMLElement, from: number): NonNullable<Press["box"]> {
  const rects = [...bar.querySelectorAll('[role="tab"]')].map((tab) => tab.getBoundingClientRect());
  const mine = rects[from] as DOMRect;
  const first = rects[0] as DOMRect;
  const last = rects.at(-1) as DOMRect;
  const gap = Number.parseFloat(getComputedStyle(bar).columnGap) || 0;
  return {
    rects,
    from,
    minDx: first.left - mine.left,
    maxDx: last.right - mine.right,
    step: mine.width + gap,
  };
}

/** The gap the dragged tab's middle is over: the number of tabs whose middle is left of it. */
function slotFor(box: NonNullable<Press["box"]>, dx: number): number {
  const mine = box.rects[box.from] as DOMRect;
  const middle = mine.left + mine.width / 2 + dx;
  return box.rects.filter((rect) => middle >= rect.left + rect.width / 2).length;
}

/** The click that follows a drag's release is not a selection; `until` is when it stops counting. */
function swallowNextClick(flag: { current: boolean }, until: "release" | "next press") {
  flag.current = true;
  // After a release the click comes straight away; after Escape the button may still be held.
  if (until === "release") {
    setTimeout(() => {
      flag.current = false;
    }, 0);
  }
}

/**
 * Dragging a tab along the bar with the pointer (tickets #5085). A press that moves further
 * than a few pixels drags: the tab follows the pointer sideways, kept inside the bar, and the
 * other tabs slide aside (`offsetOf`) to open the gap it would drop in; letting go moves it
 * there. Escape or a cancelled pointer drops it where it was. No text is selected meanwhile. A
 * drag ends with a click, which `consumeClick` swallows so the drag does not also select a
 * tab. Pointer events rather than the browser's drag and drop, which the desktop window does
 * not pass on every system; the keyboard moves tabs from the tab menu and with
 * Ctrl+Shift+Page Up and Page Down.
 */
export function useTabDrag(tabs: TabsApi, bar: RefObject<HTMLElement | null>) {
  const press = useRef<Press | null>(null);
  const swallowClick = useRef(false);
  const [dragging, setDragging] = useState<Dragging | null>(null);
  const isDragging = dragging !== null;

  // Synchronizes with the keyboard and text selection while a drag is going, which live
  // outside React: Escape cancels, and nothing is selected by the moving pointer.
  useEffect(() => {
    if (!isDragging) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      press.current = null;
      setDragging(null);
      swallowNextClick(swallowClick, "next press");
    };
    const noSelect = (event: Event) => event.preventDefault();
    document.addEventListener("keydown", onKey);
    document.addEventListener("selectstart", noSelect);
    document.body.style.userSelect = "none";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("selectstart", noSelect);
      document.body.style.userSelect = "";
    };
  }, [isDragging]);

  function finish(commit: boolean) {
    const current = press.current;
    if (current?.box) {
      swallowNextClick(swallowClick, "release");
      if (commit && current.latest) tabs.reorder(current.id, current.latest.slot);
    }
    press.current = null;
    setDragging(null);
  }

  const from = dragging ? tabs.tabs.findIndex((tab) => tab.id === dragging.id) : -1;
  return {
    draggedId: dragging?.id ?? null,
    /** How far tab number `index` is shifted while a drag is going: the dragged tab follows the pointer. */
    offsetOf: (index: number): number => {
      const step = press.current?.box?.step ?? 0;
      if (!dragging || step === 0) return 0;
      if (index === from) return dragging.dx;
      if (dragging.slot > from + 1 && index > from && index < dragging.slot) return -step;
      if (dragging.slot < from && index >= dragging.slot && index < from) return step;
      return 0;
    },
    /** True once after a drag ended: the click that follows it is not a selection. */
    consumeClick: () => {
      const swallow = swallowClick.current;
      swallowClick.current = false;
      return swallow;
    },
    /** Handlers for the tab `id`. */
    handlers: (id: string) => ({
      // Keeps the press from starting a text selection; the tab still takes focus.
      onMouseDown: (event: MouseEvent<HTMLElement>) => {
        if (event.button !== 0) return;
        event.preventDefault();
        event.currentTarget.focus();
      },
      onPointerDown: (event: PointerEvent<HTMLElement>) => {
        const onClose = (event.target as Element).closest("[data-close]");
        if (event.button !== 0 || !event.isPrimary || onClose) return;
        swallowClick.current = false;
        press.current = {
          id,
          pointerId: event.pointerId,
          startX: event.clientX,
          box: null,
          latest: null,
        };
      },
      onPointerMove: (event: PointerEvent<HTMLElement>) => {
        const current = press.current;
        const element = bar.current;
        if (!current || !element || current.pointerId !== event.pointerId) return;
        const moved = event.clientX - current.startX;
        if (!current.box) {
          if (Math.abs(moved) < DRAG_THRESHOLD) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          const index = tabs.tabs.findIndex((tab) => tab.id === current.id);
          current.box = measure(element, index);
        }
        const dx = Math.min(Math.max(moved, current.box.minDx), current.box.maxDx);
        current.latest = { id: current.id, dx, slot: slotFor(current.box, dx) };
        setDragging(current.latest);
      },
      onPointerUp: (event: PointerEvent<HTMLElement>) => {
        if (press.current?.pointerId === event.pointerId) finish(true);
      },
      onPointerCancel: () => finish(false),
    }),
  };
}
