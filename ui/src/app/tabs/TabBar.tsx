import { Plus, X } from "lucide-react";
import { type KeyboardEvent, useRef, useState } from "react";
import { Button, Tooltip, TooltipTriggerStateContext, VisuallyHidden } from "react-aria-components";
import type { ActionItem } from "@/components/RowActions/ActionMenu";
import { type MenuPoint, PointMenu } from "./PointMenu";
import styles from "./TabBar.module.css";
import type { TabLabel } from "./TabPanel";
import { MAX_TABS, type Tab } from "./tabsState";
import { useTabDrag } from "./useTabDrag";
import type { TabsApi } from "./useTabs";

/** The title of a tab whose page has not shown its heading yet. */
const LOADING_TITLE = "Loading…";

/**
 * The tabs above the page: one per open page, a New tab button and the count of open tabs.
 * Right-clicking a tab opens its menu. Arrow keys move between tabs, Home and End go to the
 * first and last, Delete closes the focused tab, and Shift+F10 opens its menu; Ctrl+T, Ctrl+W
 * and Ctrl+Tab work anywhere (ticket #4958). A tab shows its whole title while the bar has
 * room and hovering it shows the title in full. A tab is moved by dragging it, from its menu, or
 * with Ctrl+Shift+Page Up and Page Down; each move is announced (ticket #5085).
 */
export function TabBar({ tabs, titles }: { tabs: TabsApi; titles: Record<string, TabLabel> }) {
  const [menu, setMenu] = useState<(MenuPoint & { id: string }) | null>(null);
  const list = useRef<HTMLDivElement>(null);
  const drag = useTabDrag(tabs, list);
  const titleOf = (id: string) => titles[id]?.title || LOADING_TITLE;
  const { moved } = tabs;
  return (
    <div className={styles.bar}>
      <div
        ref={list}
        role="tablist"
        aria-label="Open pages"
        className={styles.tabs}
        data-dragging={drag.draggedId !== null || undefined}
      >
        {tabs.tabs.map((tab, index) => (
          <TabItem
            key={tab.id}
            tab={tab}
            title={titleOf(tab.id)}
            tip={titles[tab.id]?.tip || LOADING_TITLE}
            tabs={tabs}
            drag={drag}
            offset={drag.offsetOf(index)}
            onMenu={(at) => setMenu({ id: tab.id, ...at })}
          />
        ))}
      </div>
      <VisuallyHidden>
        <span role="status">
          {moved &&
            `Moved ${titleOf(moved.id)} to position ${moved.position} of ${tabs.tabs.length}`}
        </span>
      </VisuallyHidden>
      <Button
        aria-label="New tab"
        className={styles.add}
        isDisabled={tabs.isFull}
        onPress={tabs.openStartPage}
      >
        <Plus aria-hidden="true" />
      </Button>
      <span className={styles.count}>
        {tabs.tabs.length} of {MAX_TABS} tabs
      </span>
      {menu && (
        <PointMenu
          at={menu}
          label="Tab actions"
          items={tabItems(tabs, menu.id)}
          onClose={() => setMenu(null)}
        />
      )}
    </div>
  );
}

function TabItem({
  tab,
  title,
  tip,
  tabs,
  drag,
  offset,
  onMenu,
}: {
  tab: Tab;
  title: string;
  /** The tooltip: the whole title, and for a record page its list and record. */
  tip: string;
  tabs: TabsApi;
  drag: ReturnType<typeof useTabDrag>;
  /** How far the tab is shifted sideways while a tab is dragged, in pixels. */
  offset: number;
  onMenu: (at: MenuPoint) => void;
}) {
  const isActive = tab.id === tabs.activeId;
  const ref = useRef<HTMLDivElement>(null);
  const [isOpen, setOpen] = useState(false);
  const state = {
    isOpen: isOpen && drag.draggedId === null,
    shouldSkipAnimation: true,
    open: () => setOpen(true),
    close: () => setOpen(false),
  };
  return (
    <>
      <div
        ref={ref}
        id={`${tab.id}-tab`}
        role="tab"
        tabIndex={isActive ? 0 : -1}
        aria-selected={isActive}
        aria-controls={`${tab.id}-panel`}
        data-active={isActive || undefined}
        data-dragging={drag.draggedId === tab.id || undefined}
        style={offset === 0 ? undefined : { transform: `translateX(${offset}px)` }}
        className={styles.tab}
        {...drag.handlers(tab.id)}
        onPointerEnter={() => setOpen(true)}
        onPointerLeave={() => setOpen(false)}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onClick={() => {
          if (!drag.consumeClick()) tabs.activate(tab.id);
        }}
        onContextMenu={(event) => {
          event.preventDefault();
          onMenu({ x: event.clientX, y: event.clientY });
        }}
        onAuxClick={(event) => {
          if (event.button === 1) tabs.close(tab.id);
        }}
        onKeyDown={(event) => {
          if (event.key === "Escape") setOpen(false);
          onTabKey(event, tab.id, tabs, onMenu);
        }}
      >
        <span className={styles.title}>{title}</span>
        {tabs.withUnsavedInput.has(tab.id) && (
          <span role="img" aria-label="Unsaved input" className={styles.dot} />
        )}
        {/* A pointer shortcut; the keyboard closes with Delete, Ctrl+W or the tab's menu. */}
        <span
          aria-hidden="true"
          data-close
          className={styles.close}
          onClick={(event) => {
            event.stopPropagation();
            tabs.close(tab.id);
          }}
        >
          <X />
        </span>
      </div>
      <TooltipTriggerStateContext.Provider value={state}>
        <Tooltip triggerRef={ref} placement="bottom start" className={styles.tooltip}>
          {tip}
        </Tooltip>
      </TooltipTriggerStateContext.Provider>
    </>
  );
}

function onTabKey(
  event: KeyboardEvent<HTMLElement>,
  id: string,
  tabs: TabsApi,
  onMenu: (at: MenuPoint) => void,
) {
  const all = tabs.tabs;
  const index = all.findIndex((tab) => tab.id === id);
  const target: Record<string, Tab | undefined> = {
    ArrowLeft: all[(index - 1 + all.length) % all.length],
    ArrowRight: all[(index + 1) % all.length],
    Home: all[0],
    End: all.at(-1),
  };
  const moveTo = target[event.key];
  if (event.key === "F10" && event.shiftKey) {
    const box = event.currentTarget.getBoundingClientRect();
    event.preventDefault();
    onMenu({ x: box.left, y: box.bottom });
  } else if (event.key === "Enter" || event.key === " ") {
    event.preventDefault();
    tabs.activate(id);
  } else if (event.key === "Delete") {
    event.preventDefault();
    tabs.close(id);
  } else if (moveTo) {
    event.preventDefault();
    tabs.activate(moveTo.id);
    document.getElementById(`${moveTo.id}-tab`)?.focus();
  }
}

function tabItems(tabs: TabsApi, id: string): ActionItem[] {
  const index = tabs.tabs.findIndex((tab) => tab.id === id);
  return [
    {
      id: "new",
      label: "New tab",
      shortcut: "Ctrl+T",
      isDisabled: tabs.isFull,
      onAction: tabs.openStartPage,
    },
    {
      id: "duplicate",
      label: "Duplicate tab",
      isDisabled: tabs.isFull,
      onAction: () => tabs.duplicate(id),
    },
    {
      id: "move-left",
      label: "Move tab left",
      shortcut: "Ctrl+Shift+Page Up",
      isSeparated: true,
      isDisabled: index === 0,
      onAction: () => tabs.shift(id, -1),
    },
    {
      id: "move-right",
      label: "Move tab right",
      shortcut: "Ctrl+Shift+Page Down",
      isDisabled: index === tabs.tabs.length - 1,
      onAction: () => tabs.shift(id, 1),
    },
    {
      id: "close",
      label: "Close tab",
      shortcut: "Ctrl+W",
      isSeparated: true,
      onAction: () => tabs.close(id),
    },
    {
      id: "close-others",
      label: "Close other tabs",
      isDisabled: tabs.tabs.length < 2,
      onAction: () => tabs.closeOthers(id),
    },
    {
      id: "close-right",
      label: "Close tabs to the right",
      isDisabled: index === tabs.tabs.length - 1,
      onAction: () => tabs.closeToRight(id),
    },
  ];
}
