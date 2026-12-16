import { screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { OrderSummary } from "@/generated/OrderSummary";
import { openRow, openRowActions } from "@/lib/test/grid";
import { mockCommands } from "@/lib/test/ipc";
import { WALKTHROUGH_TIMEOUT_MS } from "@/lib/test/keyboard";
import { mockGridLayout } from "@/lib/test/layout";
import { renderRoutes } from "@/lib/test/router";
import {
  ACCESSION_ID,
  ORDER_ID,
  SUBJECT_ID,
  SUBJECT_VIEW,
  SUMMARY,
  sessionWith,
} from "../testData";
import { PatientsPage } from "./PatientsPage";

const ORDER: OrderSummary = {
  orderId: ORDER_ID,
  subjectId: SUBJECT_ID,
  patientFamilyName: "Patient",
  patientGivenNames: "Test",
  patientBirthDate: "1970-01-01",
  patientIdentifiers: [],
  placerOrderId: null,
  clientName: "Synthetic Family Clinic",
  sampleBarcodes: [],
  accessions: [{ accessionId: ACCESSION_ID, accessionNumber: "A26000005" }],
  itemCount: 3,
  orderedTests: [
    { code: "AMP", name: "Amphetamines", kind: "initial" },
    { code: "COC", name: "Cocaine", kind: "initial" },
    { code: "OPI", name: "Opiates", kind: "initial" },
  ],
  progress: "reported",
  status: "accepted",
  receivedAt: "2026-10-12T14:05:00Z",
  version: 1,
  revision: 1,
  openHoldCount: 0,
};

function renderPage(capabilities: string[], commands: Record<string, () => unknown> = {}) {
  mockCommands({
    current_session: () => sessionWith(capabilities),
    search_subjects: () => [SUMMARY],
    get_subject: () => ({ ...SUBJECT_VIEW, email: null }),
    list_orders: () => [ORDER],
    ...commands,
  });
  return renderRoutes([{ path: "/patients", element: <PatientsPage /> }], "/patients");
}

describe("Patient side panel", { timeout: WALKTHROUGH_TIMEOUT_MS }, () => {
  beforeEach(mockGridLayout);

  it("shows the patient's identity, portal email and latest orders, and links to the page", async () => {
    const { user, router } = renderPage(["enter_orders"]);
    await openRow(user, "Patient, Test");
    const panel = within(await screen.findByRole("region", { name: "Patient, Test" }));
    expect(panel.getByText("No identity hold")).toBeTruthy();
    expect(await panel.findByText("MRN-00001 (SYN-CLINIC MR)")).toBeTruthy();
    expect(panel.getByText(/Nothing is sent to the patient portal/)).toBeTruthy();
    expect(await panel.findByRole("link", { name: "A26000005" })).toHaveProperty(
      "pathname",
      `/orders/${ORDER_ID}`,
    );
    expect(panel.getByText(/Amphetamines, Cocaine \+1/)).toBeTruthy();
    expect(panel.getByText("Reported")).toBeTruthy();
    expect(panel.getByRole("link", { name: "Open page" })).toHaveProperty(
      "pathname",
      `/patients/${SUBJECT_ID}`,
    );
    await user.click(panel.getByRole("button", { name: "New order" }));
    expect(router.state.location.pathname).toBe("/orders/new");
  });

  it("closes with Escape and returns to the list", async () => {
    const { user, router } = renderPage(["enter_orders"]);
    await openRow(user, "Patient, Test");
    const panel = await screen.findByRole("region", { name: "Patient, Test" });
    await user.click(within(panel).getByRole("heading", { name: "Patient, Test" }));
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("region", { name: "Patient, Test" })).toBeNull();
    expect(router.state.location.search).toBe("");
  });

  it("offers the patient's page from the row's menu", async () => {
    const { user, router } = renderPage(["enter_orders"]);
    await screen.findByRole("gridcell", { name: "Patient, Test" });
    const menu = await openRowActions(user, "Patient, Test");
    await user.click(within(menu).getByRole("menuitem", { name: "Patient details" }));
    expect(router.state.location.pathname).toBe(`/patients/${SUBJECT_ID}`);
  });

  it("with identity-review authority alone, reads and orders nothing", async () => {
    const orders = vi.fn(() => [ORDER]);
    const { user } = renderPage(["manage_quality"], { list_orders: orders });
    await openRow(user, "Patient, Test");
    const panel = within(await screen.findByRole("region", { name: "Patient, Test" }));
    expect(await panel.findByText("MRN-00001 (SYN-CLINIC MR)")).toBeTruthy();
    expect(panel.queryByRole("button", { name: "New order" })).toBeNull();
    expect(panel.queryByRole("heading", { name: "Orders" })).toBeNull();
    expect(orders).not.toHaveBeenCalled();
  });
});
