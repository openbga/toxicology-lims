import { screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { expectNoA11yViolations } from "@/lib/test/a11y";
import { mockGridLayout } from "@/lib/test/layout";
import { DONE, OVERVIEW, renderPage } from "./exitExportTestData";

const FAILED = {
  ...DONE,
  exportId: "00000000-0000-7000-8000-0000000000a3",
  state: "failed",
  requestedAt: "2026-10-12T09:00:00Z",
  finishedAt: "2026-10-12T09:00:20Z",
  folderLabel: "USB",
  folderPath: "E:\\",
  packageName: null,
  databaseBytes: null,
  artifactCount: null,
  manifestSha256: null,
  failureCode: "write_failed",
  reason: "Leaving",
};

/** An export made before the path and reason were kept. */
const OLD = {
  ...DONE,
  exportId: "00000000-0000-7000-8000-0000000000a4",
  requestedAt: "2026-09-01T09:00:00Z",
  folderPath: null,
  reason: null,
};

describe("Exit export list and panel (#5086)", () => {
  beforeEach(mockGridLayout);

  it("summarizes the last export and what changed since, with the reminder", async () => {
    renderPage();
    const summary = await screen.findByRole("region", { name: "Exit export summary" });
    expect(within(summary).getByText("Last export")).toBeTruthy();
    expect(within(summary).getByText("Verified")).toBeTruthy();
    expect(within(summary).getByText("Since then")).toBeTruthy();
    expect(within(summary).getByText("212 audit events, 3 reports")).toBeTruthy();
    expect(within(summary).getByText(/holds patient information in plain files/)).toBeTruthy();
  });

  it("names the baseline when the last export did not verify, and omits it when there is none", async () => {
    const first = renderPage({ list_exit_exports: () => [FAILED, DONE] });
    expect(await screen.findByText("Since the last verified export")).toBeTruthy();
    first.unmount();
    renderPage({
      list_exit_exports: () => [FAILED],
      get_exit_export_overview: () => ({ ...OVERVIEW, changesSince: null }),
    });
    expect(await screen.findByText("Failure")).toBeTruthy();
    expect(screen.queryByText(/^Since/)).toBeNull();
  });

  it("shows short columns, the folder path and sizes, and failures in words only when failed", async () => {
    const { container } = renderPage({ list_exit_exports: () => [DONE, FAILED] });
    expect(await screen.findByRole("columnheader", { name: /^Requested \(/ })).toBeTruthy();
    for (const name of ["By", "State", "Folder", "Size", "Took", "Failure"]) {
      expect(screen.getByRole("columnheader", { name })).toBeTruthy();
    }
    const rows = screen.getAllByRole("row").slice(1);
    const done = within(rows[0] as HTMLElement);
    expect(done.getByText("E:\\Exports\\Encrypted drive E")).toBeTruthy();
    expect(done.getByText("50.0 MiB · 12 files")).toBeTruthy();
    expect(done.getByText("4 min 0 s")).toBeTruthy();
    expect(done.queryByText(/drive is full/)).toBeNull();
    expect(done.queryByText("None")).toBeNull();
    const failed = within(rows[1] as HTMLElement);
    expect(failed.getByText("The drive is full or was removed while writing")).toBeTruthy();
    expect(failed.getByText("20 s")).toBeTruthy();
    expect(screen.queryByText("write_failed")).toBeNull();
    // The package name and SHA-256 are in the panel, not in the list.
    expect(screen.queryByText(DONE.packageName as string)).toBeNull();
    await expectNoA11yViolations(container, { wholePage: true });
  });

  it.each([
    ["folder_unusable", "The folder could not be used"],
    ["readback_mismatch", "A file read back differs from the manifest"],
    ["something_new", "The export failed (something_new)"],
  ])("says %s in words", async (code, words) => {
    renderPage({ list_exit_exports: () => [{ ...FAILED, failureCode: code }] });
    expect(await screen.findByText(words)).toBeTruthy();
  });

  it("opens a row in a side panel with the package, SHA-256 and times in full", async () => {
    const { user, container } = renderPage();
    await user.click(await screen.findByText("Test Operator"));
    const panel = await screen.findByRole("region", { name: /^Exit export · / });
    const inPanel = within(panel);
    expect(inPanel.getByText("Verified")).toBeTruthy();
    expect(inPanel.getByText(DONE.packageName as string)).toBeTruthy();
    expect(inPanel.getByText(DONE.manifestSha256 as string)).toBeTruthy();
    expect(inPanel.getByText(/Database 50.0 MiB · 12 stored files · audit anchors/)).toBeTruthy();
    expect(inPanel.getByText("Independent copy before the annual audit")).toBeTruthy();
    expect(inPanel.getByText(/read back and verified/)).toBeTruthy();
    expect(inPanel.getByText(/Requested/)).toBeTruthy();
    expect(inPanel.getByRole("link", { name: "View in audit trail" }).getAttribute("href")).toBe(
      `/audit?recordType=exit_export&recordId=${DONE.exportId}`,
    );
    expect(inPanel.getByText(/run the verifier in the package folder/)).toBeTruthy();
    await expectNoA11yViolations(container, { wholePage: true });
  });

  it("opens the folder through the engine, and copies the SHA-256", async () => {
    const open = vi.fn(() => null);
    const { user } = renderPage({ open_exit_export_folder: open });
    await user.click(await screen.findByText("Test Operator"));
    const panel = within(await screen.findByRole("region", { name: /^Exit export · / }));
    await user.click(panel.getByRole("button", { name: "Open folder" }));
    expect(open).toHaveBeenCalledWith({ input: { exportId: DONE.exportId } });
    await user.click(panel.getByRole("button", { name: "Copy SHA-256" }));
    expect(await navigator.clipboard.readText()).toBe(DONE.manifestSha256);
    expect(await screen.findByText("SHA-256 copied")).toBeTruthy();
  });

  it("says why the folder was not opened", async () => {
    const { user } = renderPage({
      open_exit_export_folder: () =>
        Promise.reject({
          code: "conflict",
          message: "The export folder is not available now.",
          fieldErrors: [],
          gateReasons: [],
          correlationId: "corr-test-0001",
        }),
    });
    await user.click(await screen.findByText("Test Operator"));
    const panel = within(await screen.findByRole("region", { name: /^Exit export · / }));
    await user.click(panel.getByRole("button", { name: "Open folder" }));
    expect(await screen.findByText("Folder not opened")).toBeTruthy();
    expect(screen.getByText("The export folder is not available now.")).toBeTruthy();
  });

  it("has the row menu Open, Open folder, Copy SHA-256 and View in audit trail", async () => {
    const { user } = renderPage();
    await user.click(await screen.findByRole("button", { name: /^Actions for exit export/ }));
    const menu = within(await screen.findByRole("menu"));
    const names = menu.getAllByRole("menuitem").map((item) => item.textContent);
    expect(names).toEqual(["Open", "Open folder", "Copy SHA-256", "View in audit trail"]);
    await user.click(menu.getByRole("menuitem", { name: "Open" }));
    expect(await screen.findByRole("region", { name: /^Exit export · / })).toBeTruthy();
  });

  it("offers only what an export has: no folder or checksum for an old failed one, no audit without the right", async () => {
    const { user } = renderPage(
      {
        list_exit_exports: () => [
          { ...OLD, state: "failed", manifestSha256: null, failureCode: "write_failed" },
        ],
      },
      ["export"],
    );
    await user.click(await screen.findByRole("button", { name: /^Actions for exit export/ }));
    const menu = within(await screen.findByRole("menu"));
    expect(menu.getAllByRole("menuitem").map((item) => item.textContent)).toEqual(["Open"]);
  });

  it("shows the folder name and that the path was not kept for an older export", async () => {
    const { user } = renderPage({ list_exit_exports: () => [OLD] });
    await user.click(await screen.findByText("Test Operator"));
    const panel = within(await screen.findByRole("region", { name: /^Exit export · / }));
    expect(panel.getByText("Encrypted drive E (the full path was not kept)")).toBeTruthy();
    expect(panel.getByText("Not kept here; see the audit trail")).toBeTruthy();
    expect(panel.queryByRole("button", { name: "Open folder" })).toBeNull();
  });
});
