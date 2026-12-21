import { screen } from "@testing-library/react";
import type { UserEvent } from "@testing-library/user-event";
import { StrictMode } from "react";
import { TEST_SESSION } from "@/features/auth/testSession";
import { hostHealth } from "@/features/operations/testData";
import type { SessionInfo } from "@/generated/SessionInfo";
import type { WorkQueueSummary } from "@/generated/WorkQueueSummary";
import { mockCommands } from "@/lib/test/ipc";
import { renderWithProviders } from "@/lib/test/render";
import { SessionRoot } from "./SessionRoot";
import type { TabRouter } from "./tabs/tabsState";

/** Synthetic frame data for the shell tests. No real laboratory data. */

export const LISTENER = {
  instrumentId: "00000000-0000-7000-8000-0000000000a1",
  instrumentName: "Synthetic Analyzer 1",
  state: "receiving",
  lastActivityAt: "2026-10-12T14:03:05Z",
  detail: null,
};

export const LAB_PROFILE = {
  profileId: "00000000-0000-7000-8000-00000000f001",
  version: 1,
  name: "Synthetic Toxicology Laboratory",
  addressLines: ["1 Example Way", "Springfield, ZZ 00000"],
  cliaId: "00D0000000",
  director: "Dr. Test Director",
  phone: "555-0100",
  timeZone: "UTC",
  billingNpi: null,
  taxId: null,
  reason: null,
  setBy: "00000000-0000-7000-8000-000000000001",
  setAt: "2026-10-12T08:00:00Z",
};

export function queue(overrides: Partial<WorkQueueSummary>): WorkQueueSummary {
  return {
    queue: "review_ready",
    label: "Results ready for review",
    area: "review",
    ownerCapability: "review_results",
    count: 0,
    countCapped: false,
    oldestSince: null,
    nextAction: "Review",
    ...overrides,
  };
}

/**
 * Renders the whole app at `path` for a session holding `capabilities`, with the frame's
 * commands answered; `commands` adds or replaces answers. `router` is the router of the tab
 * that is shown, for checking where a screen navigated to.
 */
export function renderApp(
  path: string,
  capabilities: readonly string[],
  commands: Record<string, (args: unknown) => unknown> = {},
  { strict = false }: { strict?: boolean } = {},
) {
  const session: SessionInfo = { ...TEST_SESSION, capabilities: [...capabilities] };
  mockCommands({
    current_session: () => session,
    list_listener_status: () => [],
    get_listener_restart: () => null,
    list_work_queues: () => [],
    list_orders: () => [],
    list_runs: () => [],
    list_report_turnarounds: () => [],
    get_worklist_overview: () => ({ methods: [], waiting: 0 }),
    get_host_health: () => hostHealth(),
    get_recovery_reconciliation: () => null,
    get_laboratory_profile: () => LAB_PROFILE,
    app_info: () => ({ appVersion: "0.1.0", webviewVersion: null, platform: "linux-x86_64" }),
    ...commands,
  });
  let shown: TabRouter | null = null;
  const frame = (
    <SessionRoot
      initialPath={path}
      onActiveRouter={(router) => {
        shown = router;
      }}
    />
  );
  // The development build runs every effect twice, as `<StrictMode>` does.
  const result = renderWithProviders(strict ? <StrictMode>{frame}</StrictMode> : frame);
  // Stands for the shown tab's router before the tab exists, and follows tab changes.
  const router = new Proxy({} as TabRouter, {
    get: (_target, property) => {
      const current = shown as unknown as Record<string | symbol, unknown>;
      const value = current[property];
      return typeof value === "function" ? value.bind(current) : value;
    },
  });
  return { ...result, router };
}

/** Opens page help from the top bar's Help menu. */
export async function openPageHelp(user: UserEvent) {
  await user.click(await screen.findByRole("button", { name: /^Help/ }));
  await user.click(await screen.findByRole("menuitem", { name: "Page help" }));
}
