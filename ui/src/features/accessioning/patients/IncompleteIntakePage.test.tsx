import { screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { openRow } from "@/lib/test/grid";
import { chooseWithKeyboard, WALKTHROUGH_TIMEOUT_MS } from "@/lib/test/keyboard";
import { mockGridLayout } from "@/lib/test/layout";
import { SUMMARY } from "../testData";
import { CLERK, INTAKE, intakePage, REVIEWER, renderIntake } from "./intakeTestData";

describe("Incomplete identity intake mocked IPC", { timeout: WALKTHROUGH_TIMEOUT_MS }, () => {
  beforeEach(mockGridLayout);
  it("leads back to Patients, or to Work queues when Work queues opened the page", async () => {
    const first = renderIntake();
    const trail = async () =>
      within(await screen.findByRole("navigation", { name: "Breadcrumb" }))
        .getAllByRole("link")
        .map((link) => link.textContent);
    expect(await trail()).toEqual(["Patients", "Incomplete identity intake"]);
    first.unmount();
    renderIntake({}, { state: { fromWorkQueues: "/work-queues?empty=show" } });
    expect(await trail()).toEqual(["Work queues", "Incomplete identity intake"]);
    expect(screen.getByRole("link", { name: "Work queues" }).getAttribute("href")).toContain(
      "/work-queues?empty=show",
    );
  });
  it("retains unknown birth information without constructing a DOB or creating a patient", async () => {
    const record = vi.fn(() => INTAKE);
    const register = vi.fn();
    const { user } = renderIntake({ record_intake_deferral: record, register_subject: register });
    await user.click(await screen.findByRole("button", { name: "Record incomplete intake" }));
    const dialog = await screen.findByRole("dialog", { name: "Record incomplete identity intake" });
    await user.type(
      within(dialog).getByRole("textbox", { name: /Name as supplied/ }),
      "Incomplete Person",
    );
    await chooseWithKeyboard(user, /Available birth information$/, "Unknown");
    await user.type(
      within(dialog).getByRole("textbox", { name: /Source reference/ }),
      "Synthetic source 42",
    );
    await user.type(
      within(dialog).getByRole("textbox", { name: /Reason intake is deferred/ }),
      "Complete birth date not supplied",
    );
    await user.click(within(dialog).getByRole("button", { name: "Retain incomplete intake" }));
    expect(await screen.findByText("Incomplete intake retained")).toBeTruthy();
    expect(record).toHaveBeenCalledWith({
      input: {
        suppliedName: "Incomplete Person",
        birthEvidenceKind: "unknown",
        birthEvidenceText: null,
        sourceReference: "Synthetic source 42",
        reason: "Complete birth date not supplied",
      },
    });
    expect(register).not.toHaveBeenCalled();
  });
  it("shows birth information and disposition with the form's labels", async () => {
    renderIntake({
      list_intake_deferrals: () =>
        intakePage([
          INTAKE,
          {
            ...INTAKE,
            intakeId: "partial",
            birthEvidenceKind: "partial_date",
            birthEvidenceText: "1985",
          },
          {
            ...INTAKE,
            intakeId: "age",
            birthEvidenceKind: "supplied_age",
            birthEvidenceText: "About 40",
            disposition: "declined",
          },
        ]),
    });
    const grid = await screen.findByRole("grid", { name: "Incomplete intake records" });
    for (const text of ["Unknown", "Partial date: 1985", "Supplied age: About 40", "Declined"]) {
      expect(within(grid).getByText(text)).toBeTruthy();
    }
    expect(within(grid).getAllByText("Awaiting verified identity")).toHaveLength(2);
    expect(within(grid).queryByText(/partial date|supplied age|declined|unknown:/)).toBeNull();
  });
  it("clears a chosen birth information, which is then asked for again", async () => {
    const record = vi.fn(() => INTAKE);
    const { user } = renderIntake({ record_intake_deferral: record });
    await user.click(await screen.findByRole("button", { name: "Record incomplete intake" }));
    const dialog = await screen.findByRole("dialog", { name: "Record incomplete identity intake" });
    await chooseWithKeyboard(user, /Available birth information$/, "Partial date");
    await user.click(
      within(dialog).getByRole("button", { name: "Clear Available birth information" }),
    );
    const trigger = within(dialog).getByRole("button", {
      name: /Available birth information/,
      expanded: false,
    });
    expect(trigger.textContent).toContain("Select…");
    expect(document.activeElement).toBe(trigger);
    await user.click(within(dialog).getByRole("button", { name: "Retain incomplete intake" }));
    expect(await within(dialog).findByText("Choose available birth information.")).toBeTruthy();
    expect(record).not.toHaveBeenCalled();
  });
  it("requires the supplied text for a partial date before saving, and not for Unknown", async () => {
    const record = vi.fn(() => INTAKE);
    const { user } = renderIntake({ record_intake_deferral: record });
    await user.click(await screen.findByRole("button", { name: "Record incomplete intake" }));
    const dialog = await screen.findByRole("dialog", { name: "Record incomplete identity intake" });
    const text = within(dialog).getByRole("textbox", { name: /Exact supplied date or age text/ });
    expect(text.getAttribute("aria-required")).not.toBe("true");
    await chooseWithKeyboard(user, /Available birth information$/, "Partial date");
    expect(text.getAttribute("aria-required")).toBe("true");
    await user.type(
      within(dialog).getByRole("textbox", { name: /Name as supplied/ }),
      "TEST, Name",
    );
    await user.type(
      within(dialog).getByRole("textbox", { name: /Source reference/ }),
      "TEST-REQ-1",
    );
    await user.type(
      within(dialog).getByRole("textbox", { name: /Reason intake is deferred/ }),
      "Birth date incomplete on requisition",
    );
    await user.click(within(dialog).getByRole("button", { name: "Retain incomplete intake" }));
    expect(
      await within(dialog).findByText("Enter the partial date or age exactly as supplied."),
    ).toBeTruthy();
    expect(record).not.toHaveBeenCalled();
    expect(within(dialog).queryByText("Not recorded")).toBeNull();
    await user.click(
      within(dialog).getByRole("button", { name: /Available birth information$/, expanded: false }),
    );
    await user.click(await screen.findByRole("option", { name: "Unknown" }));
    expect(text.getAttribute("aria-required")).not.toBe("true");
  });
  it("resolves only after an explicit existing-patient choice and source-backed disposition", async () => {
    const resolve = vi.fn(() => ({
      ...INTAKE,
      revision: 2,
      disposition: "resolved",
      subjectId: SUMMARY.subjectId,
    }));
    const { user } = renderIntake({ resolve_intake_deferral: resolve });
    await openRow(user, "Incomplete Person");
    await user.click(await screen.findByRole("button", { name: "Resolve with verified patient" }));
    expect(resolve).not.toHaveBeenCalled();
    expect(screen.queryByRole("dialog", { name: "Resolve incomplete identity intake" })).toBeNull();
    await openRow(user, "Patient, Test");
    const dialog = await screen.findByRole("dialog", {
      name: "Resolve incomplete identity intake",
    });
    await user.type(
      within(dialog).getByRole("textbox", { name: /Verification or decline source/ }),
      "Verified synthetic identity source",
    );
    await user.type(
      within(dialog).getByRole("textbox", { name: /Disposition reason/ }),
      "Patient identity confirmed from source",
    );
    await user.click(within(dialog).getByRole("button", { name: "Record disposition" }));
    expect(await screen.findByText("Intake disposition recorded")).toBeTruthy();
    expect(resolve).toHaveBeenCalledWith({
      input: {
        intakeId: INTAKE.intakeId,
        expectedRevision: 1,
        disposition: "resolved",
        subjectId: SUMMARY.subjectId,
        sourceReference: "Verified synthetic identity source",
        reason: "Patient identity confirmed from source",
      },
    });
  });
  it("shows a concurrent disposition in the open intake after Refresh, without its actions", async () => {
    const list = vi
      .fn()
      .mockReturnValueOnce(intakePage([INTAKE]))
      .mockReturnValue(
        intakePage([
          {
            ...INTAKE,
            revision: 2,
            disposition: "declined",
            dispositionReason: "Source withdrew intake",
            dispositionSource: "Synthetic source",
            disposedBy: REVIEWER,
            disposedByDisplay: "Test Intake Reviewer",
            disposedAt: "2026-11-05T11:00:00.000000000Z",
          },
        ]),
      );
    const { user } = renderIntake({ list_intake_deferrals: list });
    await openRow(user, "Incomplete Person");
    const panel = await screen.findByRole("region", { name: "Intake: Incomplete Person" });
    expect(
      within(panel).getByRole("button", { name: "Resolve with verified patient" }),
    ).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Refresh" }));
    await vi.waitFor(() => expect(list).toHaveBeenCalledTimes(2));
    expect(await within(panel).findByText("Source withdrew intake")).toBeTruthy();
    expect(within(panel).getByText("Declined")).toBeTruthy();
    expect(
      within(panel).queryByRole("button", { name: "Resolve with verified patient" }),
    ).toBeNull();
    expect(within(panel).queryByRole("button", { name: "Record declined intake" })).toBeNull();
    // Both actors show by account name, never by account ID.
    expect(within(panel).getByText(/by Test Intake Clerk/)).toBeTruthy();
    expect(within(panel).getByText(/by Test Intake Reviewer/)).toBeTruthy();
    expect(screen.queryByText(new RegExp(`${CLERK}|${REVIEWER}`))).toBeNull();
  });
  it("opens intake in the side panel, moves with Previous and Next, and closes with X or Escape", async () => {
    const other = { ...INTAKE, intakeId: "synthetic-intake-2", suppliedName: "Second Person" };
    const { user, router } = renderIntake({
      list_intake_deferrals: () => intakePage([INTAKE, other]),
    });
    await openRow(user, "Incomplete Person");
    expect(router.state.location.search).toBe("?open=synthetic-intake");
    const panel = screen.getByRole("region", { name: "Intake: Incomplete Person" });
    expect(within(panel).getByText("Awaiting verified identity")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Close intake" })).toBeNull();
    await user.click(within(panel).getByRole("button", { name: "Next" }));
    const second = screen.getByRole("region", { name: "Intake: Second Person" });
    await user.click(within(second).getByRole("button", { name: "Previous" }));
    await user.click(
      within(screen.getByRole("region", { name: "Intake: Incomplete Person" })).getByRole(
        "button",
        { name: "Close" },
      ),
    );
    await waitFor(() => expect(screen.queryByRole("region", { name: /^Intake:/ })).toBeNull());
    await openRow(user, "Second Person");
    // Escape closes the panel while focus is in it.
    const opened = screen.getByRole("region", { name: "Intake: Second Person" });
    await user.click(within(opened).getByRole("button", { name: "Previous" }));
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("region", { name: /^Intake:/ })).toBeNull());
  });
});
