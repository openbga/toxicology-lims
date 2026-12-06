import { screen, within } from "@testing-library/react";
import type { ExitExportOverview } from "@/generated/ExitExportOverview";
import type { ExitExportView } from "@/generated/ExitExportView";
import { mockCommands } from "@/lib/test/ipc";
import { renderRoutes } from "@/lib/test/router";
import { sessionWith } from "../testData";
import { ExitExportPage } from "./ExitExportPage";

// Synthetic exports and the shared setup of the Exit export tests.

export const DONE: ExitExportView = {
  exportId: "00000000-0000-7000-8000-0000000000a1",
  state: "succeeded",
  requestedBy: "Test Operator",
  requestedByDisplay: "Test Operator",
  requestedAt: "2026-10-13T12:00:00Z",
  finishedAt: "2026-10-13T12:04:00Z",
  folderLabel: "Encrypted drive E",
  folderPath: "E:\\Exports\\Encrypted drive E",
  reason: "Independent copy before the annual audit",
  packageName: "vibe-tox-exit-synthetic-20261013T120000Z",
  databaseBytes: 52_428_800,
  artifactCount: 12,
  manifestSha256: "cd".repeat(32),
  failureCode: null,
};

export const REQUESTED: ExitExportView = {
  ...DONE,
  exportId: "00000000-0000-7000-8000-0000000000a2",
  state: "requested",
  requestedAt: "2026-10-13T15:00:00Z",
  finishedAt: null,
  folderLabel: "Encrypted drive F",
  packageName: null,
  databaseBytes: null,
  artifactCount: null,
  manifestSha256: null,
};

export const OVERVIEW: ExitExportOverview = {
  databaseBytes: 7_864_320,
  artifactCount: 75,
  artifactBytes: 20_000_000,
  neededBytes: 31_457_280,
  changesSince: { since: "2026-10-13T12:00:00Z", auditEvents: 212, reports: 3 },
};

export function renderPage(
  commands: Record<string, (args: unknown) => unknown> = {},
  capabilities = ["export", "view_audit"],
) {
  mockCommands({
    current_session: () => sessionWith(capabilities),
    list_exit_exports: () => [DONE],
    get_exit_export_overview: () => OVERVIEW,
    ...commands,
  });
  return renderRoutes(
    [{ path: "/operations/export", element: <ExitExportPage /> }],
    "/operations/export",
  );
}

export async function openExport(user: ReturnType<typeof renderPage>["user"]) {
  await user.click(await screen.findByRole("button", { name: "Export all data" }));
  const dialog = await screen.findByRole("alertdialog", { name: "Export all data" });
  await user.type(within(dialog).getByRole("textbox", { name: /^Reason/ }), "Moving to a new LIS");
  await user.type(within(dialog).getByLabelText(/^Your password/), "synthetic-secret");
  return dialog;
}
