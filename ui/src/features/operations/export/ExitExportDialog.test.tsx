import { screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { expectNoA11yViolations } from "@/lib/test/a11y";
import { engineError } from "@/lib/test/ipc";
import { mockGridLayout } from "@/lib/test/layout";
import { openExport, REQUESTED, renderPage } from "./exitExportTestData";

const UNENCRYPTED = engineError("validation", "Check the highlighted fields.", {
  fieldErrors: [
    {
      field: "confirmUnencrypted",
      code: "unencrypted_unconfirmed",
      message: "This folder is on a drive that is not encrypted.",
    },
  ],
});

describe("Export all data dialog (#5087)", () => {
  beforeEach(mockGridLayout);

  it("says what the package holds and the space it needs before a folder is chosen", async () => {
    const { user, container } = renderPage();
    await user.click(await screen.findByRole("button", { name: "Export all data" }));
    const dialog = await screen.findByRole("alertdialog", { name: "Export all data" });
    expect(await within(dialog).findByText("about 7.5 MiB")).toBeTruthy();
    expect(within(dialog).getByText("What the package holds")).toBeTruthy();
    expect(within(dialog).getByText("75 (report PDFs, result files)")).toBeTruthy();
    expect(
      within(dialog).getByText("audit anchors, data dictionary, independent verifier"),
    ).toBeTruthy();
    expect(within(dialog).getByText("Space needed")).toBeTruthy();
    expect(within(dialog).getByText("about 30 MiB")).toBeTruthy();
    expect(within(dialog).getByText("The package is not encrypted")).toBeTruthy();
    await expectNoA11yViolations(container, { wholePage: true });
  });

  it("gives an example reason, a primary button named for what happens next, and says nothing is written yet", async () => {
    const { user } = renderPage();
    await user.click(await screen.findByRole("button", { name: "Export all data" }));
    const dialog = await screen.findByRole("alertdialog", { name: "Export all data" });
    const reason = within(dialog).getByRole("textbox", { name: /^Reason/ });
    expect(reason.getAttribute("placeholder")).toBe(
      "e.g. Independent copy before the annual audit",
    );
    expect(
      within(dialog).getByText("Next you choose the folder; nothing is written before that."),
    ).toBeTruthy();
    const confirm = within(dialog).getByRole("button", { name: "Choose folder and export" });
    expect(confirm.getAttribute("data-variant")).not.toBe("danger");
    expect(within(dialog).queryByRole("button", { name: "Choose the folder" })).toBeNull();
  });

  it("still opens when the size cannot be measured", async () => {
    const { user } = renderPage({
      get_exit_export_overview: () => Promise.reject(engineError("internal", "Unavailable.")),
    });
    await user.click(await screen.findByRole("button", { name: "Export all data" }));
    const dialog = await screen.findByRole("alertdialog", { name: "Export all data" });
    expect(
      await within(dialog).findByText(/size of the package could not be measured/),
    ).toBeTruthy();
    expect(within(dialog).getByRole("button", { name: "Choose folder and export" })).toBeTruthy();
  });

  it("shows the engine's refusal for a drive without room, in the dialog", async () => {
    const full = engineError(
      "conflict",
      "The drive has 12 MiB free; the package needs about 30 MiB.",
    );
    const { user } = renderPage({ request_exit_export: () => Promise.reject(full) });
    const dialog = await openExport(user);
    await user.click(within(dialog).getByRole("button", { name: "Choose folder and export" }));
    expect(await within(dialog).findByText("Not exported")).toBeTruthy();
    expect(
      within(dialog).getByText("The drive has 12 MiB free; the package needs about 30 MiB."),
    ).toBeTruthy();
  });

  it("asks once more for a drive that is not encrypted, then exports to the same folder", async () => {
    let asked = 0;
    const request = vi.fn(() => (asked++ === 0 ? Promise.reject(UNENCRYPTED) : REQUESTED));
    const { user, container } = renderPage({ request_exit_export: request });
    const dialog = await openExport(user);
    await user.click(within(dialog).getByRole("button", { name: "Choose folder and export" }));
    expect(
      await within(dialog).findByText("This folder is on a drive that is not encrypted."),
    ).toBeTruthy();
    expect(within(dialog).queryByText("Not exported")).toBeNull();
    expect(within(dialog).queryByText(/nothing is written before that/)).toBeNull();
    // The plain-patient-information warning stays.
    expect(within(dialog).getByText("The package is not encrypted")).toBeTruthy();
    const tick = within(dialog).getByRole("checkbox", {
      name: "I will keep the package on this drive as I keep patient records",
    });
    expect(tick).toHaveProperty("checked", false);
    await expectNoA11yViolations(container, { wholePage: true });
    await user.click(tick);
    await user.click(within(dialog).getByRole("button", { name: "Choose folder and export" }));
    expect(await screen.findByText("Exit export requested to Encrypted drive F")).toBeTruthy();
    expect(request).toHaveBeenLastCalledWith({
      input: {
        reason: "Moving to a new LIS",
        password: "synthetic-secret",
        confirmUnencrypted: true,
      },
    });
  });
});
