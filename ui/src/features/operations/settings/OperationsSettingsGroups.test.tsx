import { screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { OperationsSettings } from "@/generated/OperationsSettings";
import type { OperationsSettingsView } from "@/generated/OperationsSettingsView";
import type { SeparationPolicyView } from "@/generated/SeparationPolicyView";
import { engineError, mockCommands } from "@/lib/test/ipc";
import { typeInto, WALKTHROUGH_TIMEOUT_MS } from "@/lib/test/keyboard";
import { renderWithProviders } from "@/lib/test/render";
import { sessionWith } from "../testData";
import { OperationsSettingsPage } from "./OperationsSettingsPage";

const VALUES: OperationsSettings = {
  backupIntervalMinutes: 60,
  keepRecent: 6,
  keepDaily: 7,
  keepWeekly: 4,
  backupWarnMinutes: 120,
  backupAlertMinutes: 240,
  offhostWarnHours: 24,
  offlineWarnDays: 7,
  restoreTestWarnDays: 90,
  kitConfirmWarnDays: 90,
  anchorWarnMinutes: 30,
  anchorIncidentHours: 24,
  diskFreeWarnGib: 10,
  osSupportWarnDays: 90,
  clockJumpSeconds: 60,
  lotExpiryWarnDays: 14,
};

const SET: OperationsSettingsView = {
  version: 2,
  values: VALUES,
  defaults: VALUES,
  reason: "QA test: raise disk warning",
  setBy: "robert-id",
  setByDisplay: "Robert Test",
  setAt: "2026-11-24T13:39:00Z",
};

const SYSTEM_POLICY: SeparationPolicyView = {
  version: 1,
  values: {
    selfApproveConfiguration: true,
    selfReleaseReports: true,
    selfVerifyDestinations: true,
  },
  reason: "First-run setup: one person runs this laboratory.",
  setBy: "sign-in-screen",
  setAt: "2026-10-22T10:57:00Z",
};

function renderPage(capabilities: string[], commands: Record<string, (args: unknown) => unknown>) {
  mockCommands({ current_session: () => sessionWith(capabilities), ...commands });
  return renderWithProviders(<OperationsSettingsPage />);
}

describe("Operations settings page groups, ranges and authors", {
  timeout: WALKTHROUGH_TIMEOUT_MS,
}, () => {
  it("groups the values under the dialog's titles with the version apart", async () => {
    renderPage(["manage_configuration"], { get_operations_settings: () => SET });
    const titles = [
      "Backups",
      "Backup and recovery warnings",
      "Audit anchoring",
      "This computer",
      "Lots",
    ];
    for (const title of titles) expect(await screen.findByText(title)).toBeTruthy();
    const group = screen.getByText("Version in force").closest("section");
    const version = within(group as HTMLElement);
    expect(version.getByText("QA test: raise disk warning")).toBeTruthy();
    expect(version.getByText("2")).toBeTruthy();
    expect(version.queryByText("Backup interval")).toBeNull();
    expect(version.getByText(/by Robert Test/)).toBeTruthy();
  });

  it("names each section in the dialog and explains what it is for", async () => {
    const { user } = renderPage(["manage_configuration"], { get_operations_settings: () => SET });
    await user.click(await screen.findByRole("button", { name: "Change operations settings" }));
    const section = await screen.findByRole("region", { name: "Backup and recovery warnings" });
    expect(within(section).getByText(/How old a backup/)).toBeTruthy();
    expect(within(section).getByLabelText(/Backup age warning/)).toBeTruthy();
  });

  it("names the system as the author of a version the app recorded", async () => {
    renderPage(["approve_configuration"], { get_separation_policy: () => SYSTEM_POLICY });
    expect(await screen.findByText(/by System \(first-run setup\)/)).toBeTruthy();
    expect(screen.queryByText(/another user/)).toBeNull();
  });

  it("shows every setting's range before saving", async () => {
    const { user } = renderPage(["manage_configuration"], { get_operations_settings: () => SET });
    await user.click(await screen.findByRole("button", { name: "Change operations settings" }));
    const dialog = await screen.findByRole("dialog", { name: "Change operations settings" });
    for (const hint of [
      "In minutes. Default 120. The app accepts 10 to 1440, above the backup interval.",
      "In minutes. Default 240. The app accepts 30 to 10080, above the warning age.",
      "In hours. Default 24. The app accepts 1 to 168.",
      "In hours. Default 24. The app accepts 1 to 168, above the warning lag.",
      "In GiB. Default 10. The app accepts 1 to 1024.",
      "In seconds. Default 60. The app accepts 10 to 3600.",
    ]) {
      expect(within(dialog).getByText(hint)).toBeTruthy();
    }
  });

  it("sends a number too large to read as the largest readable one", async () => {
    const set = vi.fn(() =>
      Promise.reject(
        engineError("validation", "Check the highlighted fields.", {
          fieldErrors: [
            {
              field: "diskFreeWarnGib",
              code: "out_of_range",
              message: "Enter a value from 1 to 1024.",
            },
          ],
        }),
      ),
    );
    const { user } = renderPage(["manage_configuration"], {
      get_operations_settings: () => SET,
      set_operations_settings: set,
    });
    await user.click(await screen.findByRole("button", { name: "Change operations settings" }));
    const dialog = await screen.findByRole("dialog", { name: "Change operations settings" });
    const field = within(dialog).getByRole("textbox", { name: /^Free disk space warning/ });
    await user.clear(field);
    await user.type(field, "99999999999");
    await typeInto(user, /^Reason/, "Too large");
    await user.click(within(dialog).getByRole("button", { name: "Save settings" }));
    expect(await within(dialog).findByText("Enter a value from 1 to 1024.")).toBeTruthy();
    expect(set).toHaveBeenCalledWith({
      input: expect.objectContaining({
        values: { ...VALUES, diskFreeWarnGib: 4_294_967_295 },
      }),
    });
  });
});
