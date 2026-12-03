import { useState } from "react";
import { useLocation } from "react-router";
import { GET_WORKLIST_OVERVIEW } from "@/features/analytics/contract";
import { LIST_WORK_QUEUES, type WorkQueueSummary } from "@/features/workqueues/contract";
import type { WorklistOverview } from "@/generated/WorklistOverview";
import { useCommandQuery } from "@/lib/commands";
import { NavGroup } from "./NavGroup";
import { NavItem, type QueueCount } from "./NavItem";
import {
  ALL_QUEUES,
  type NavSection,
  navigation,
  type Screen,
  WORKLIST_WAITING,
} from "./navigation";
import styles from "./SideNav.module.css";

/** How often the queue counts are asked for again; the count is a cheap, unaudited read. */
const COUNT_POLL_MS = 60_000;
/**
 * The waiting containers are counted by checking every method's worklist, which costs more than
 * a queue count, so the navigation asks less often; the Worklist page itself asks every minute.
 */
const WORKLIST_COUNT_POLL_MS = 300_000;

type OpenSections = Record<string, boolean>;

export type NavState = ReturnType<typeof useNavState>;

/**
 * The visible work areas, the current screen and which areas are open. The sidebar holds it so
 * its header can close every area; the current area stays marked while closed.
 */
export function useNavState(capabilities: readonly string[]) {
  const { pathname } = useLocation();
  const sections = visibleSections(capabilities);
  const current = currentScreen(sections, pathname);
  const active = sections.find(
    (section) => current !== undefined && section.screens.includes(current),
  );
  const [open, toggle, collapseAll] = useOpenSections(active);
  const anyOpen = sections.some(open);
  return { sections, current, active, open, toggle, anyOpen, collapseAll };
}

/**
 * The side navigation: the work areas the session's capabilities open, each collapsible, with
 * the engine's queue counts beside the entries. This is presentation only: the engine refuses
 * every command the person lacks the capability for. It scrolls on its own, so the top bar
 * stays in place however many entries an administrator sees.
 */
export function SideNav({ nav, collapsed }: { nav: NavState; collapsed: boolean }) {
  const { pathname } = useLocation();
  const { sections, current, active, open, toggle } = nav;
  const count = useQueueCounts(
    sections.some((section) => section.screens.some((item) => item.queue === WORKLIST_WAITING)),
  );
  const items = (screens: readonly Screen[], onNavigate?: () => void) =>
    screens.map((screen) => (
      <NavItem
        key={screen.path}
        screen={screen}
        current={screen === current ? currentKind(screen, pathname) : undefined}
        count={screen.queue === undefined ? null : count(screen.queue)}
        compact={collapsed && screen.queue === ALL_QUEUES}
        onNavigate={onNavigate}
      />
    ));
  return (
    <nav
      id="main-navigation"
      aria-label="Main"
      className={styles.nav}
      data-compact={collapsed || undefined}
    >
      <ul className={styles.list}>
        {sections.map((section) =>
          section.heading === undefined ? (
            items(section.screens)
          ) : (
            <NavGroup
              key={section.heading}
              heading={section.heading}
              icon={section.icon}
              compact={collapsed}
              active={section === active}
              count={count(
                section.screens.flatMap((screen) => (screen.queue ? [screen.queue] : [])),
              )}
              isOpen={open(section)}
              onToggle={() => toggle(section)}
            >
              {(onNavigate) => items(section.screens, onNavigate)}
            </NavGroup>
          ),
        )}
      </ul>
    </nav>
  );
}

function visibleSections(capabilities: readonly string[]): NavSection[] {
  return navigation
    .map((section) => ({
      ...section,
      screens: section.screens.filter(
        (screen) =>
          screen.capabilities === undefined ||
          screen.capabilities.some((capability) => capabilities.includes(capability)),
      ),
    }))
    .filter((section) => section.screens.length > 0);
}

/**
 * The one entry marked current: the screen itself, or the screen a detail screen sits under
 * (the longest matching path), so `/reports/release` never also marks `/reports`.
 */
function currentScreen(sections: readonly NavSection[], pathname: string): Screen | undefined {
  return sections
    .flatMap((section) => section.screens)
    .filter((screen) => pathname === screen.path || pathname.startsWith(`${screen.path}/`))
    .sort((a, b) => b.path.length - a.path.length)[0];
}

function currentKind(screen: Screen, pathname: string): "page" | "true" {
  return pathname === screen.path ? "page" : "true";
}

/**
 * Which work areas are open: the person's choice for this sign-in, else closed, so each sign-in
 * starts from a short list. Nothing is stored: signing out or locking unmounts the navigation
 * and forgets it. Going to a screen opens its area; closing every area afterwards keeps it
 * closed until the person goes to a screen in another area.
 */
function useOpenSections(active: NavSection | undefined) {
  const [prefs, setPrefs] = useState<OpenSections>({});
  // Sections are rebuilt each render, so the active one is tracked by its heading.
  const [shownFor, setShownFor] = useState<string | undefined>();
  const isOpen = (section: NavSection) => prefs[section.heading ?? ""] ?? false;
  if (active?.heading !== shownFor) {
    setShownFor(active?.heading);
    if (active?.heading !== undefined && !isOpen(active)) {
      setPrefs({ ...prefs, [active.heading]: true });
    }
  }
  const toggle = (section: NavSection) =>
    setPrefs((last) => ({ ...last, [section.heading ?? ""]: !isOpen(section) }));
  return [isOpen, toggle, () => setPrefs({})] as const;
}

type Counted = Pick<WorkQueueSummary, "queue" | "count" | "countCapped">;

/**
 * Counts only from the engine: `list_work_queues`, and for Bench › Worklist the waiting
 * containers of `get_worklist_overview`, which only people who can open it ask for. None while
 * loading or failed, never a guess. The waiting containers join a work area's total but not the
 * Work queues total, which counts only the queues that page lists.
 */
function useQueueCounts(worklistVisible: boolean): (queue: string | string[]) => QueueCount | null {
  const queues = useCommandQuery<WorkQueueSummary[]>(LIST_WORK_QUEUES, undefined, {
    refetchInterval: COUNT_POLL_MS,
  });
  const worklist = useCommandQuery<WorklistOverview>(GET_WORKLIST_OVERVIEW, undefined, {
    refetchInterval: WORKLIST_COUNT_POLL_MS,
    enabled: worklistVisible,
  });
  const waiting = worklist.data?.waiting;
  return (queue) => {
    const wanted = (code: string) =>
      queue === ALL_QUEUES
        ? code !== WORKLIST_WAITING
        : Array.isArray(queue)
          ? queue.includes(code)
          : code === queue;
    const counted: Counted[] = queues.isError
      ? []
      : (queues.data ?? []).filter((summary) => wanted(summary.queue));
    if (waiting !== undefined && wanted(WORKLIST_WAITING)) {
      counted.push({ queue: WORKLIST_WAITING, count: waiting, countCapped: false });
    }
    const total = counted.reduce((sum, summary) => sum + (summary.count ?? 0), 0);
    if (counted.some((summary) => summary.count === null)) {
      return {
        shown: total > 0 ? `${total}+` : "?",
        spoken: `${total} known waiting; some queues not counted`,
      };
    }
    if (total === 0) return null;
    return counted.some((summary) => summary.countCapped)
      ? { shown: `${total}+`, spoken: `${total} or more waiting` }
      : { shown: String(total), spoken: `${total} waiting` };
  };
}
