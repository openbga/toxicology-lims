import { screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ACCESSION_ID, container, ORDER_ID, SUMMARY } from "@/features/accessioning/testData";
import type { OrderSummary } from "@/generated/OrderSummary";
import { renderApp } from "./frameTestData";

const ORDER = {
  orderId: ORDER_ID,
  subjectId: SUMMARY.subjectId,
  patientFamilyName: "Patient",
  patientGivenNames: "Test",
  placerOrderId: "ORD-2003",
  clientName: "Synthetic Clinic",
  sampleBarcodes: ["C00000001"],
  accessions: [{ accessionId: ACCESSION_ID, accessionNumber: "A26000001" }],
} as unknown as OrderSummary;

const FOUND = {
  container: container(),
  specimenTypeCode: "urine",
  acceptance: "received",
  accessionId: ACCESSION_ID,
  accessionNumber: "A26000001",
  subject: SUMMARY,
};

const ALL = ["enter_orders", "accession"];

const notFound = () => {
  throw {
    code: "not_found",
    message: "none",
    fieldErrors: [],
    gateReasons: [],
    correlationId: "c",
  };
};

async function search(text: string, commands: Record<string, (args: unknown) => unknown> = {}) {
  const view = renderApp("/work-queues", ALL, {
    list_orders: () => [ORDER],
    search_subjects: () => [],
    find_container: notFound,
    ...commands,
  });
  const field = await screen.findByRole("searchbox", { name: "Scan or search" });
  await view.user.type(field, `${text}{Enter}`);
  return { ...view, field: field as HTMLInputElement };
}

const where = (router: { state: { location: { pathname: string } } }) =>
  router.state.location.pathname;

// Ticket #5117: every kind the field names is searched, not only container barcodes.
describe("Scan or search (#5117)", () => {
  it("opens the accession a scanned accession number names", async () => {
    const { router, field } = await search("a26000001");
    await waitFor(() => expect(where(router)).toBe(`/accessions/${ACCESSION_ID}`));
    expect(field.value).toBe("");
  });

  it("opens the order an order number names", async () => {
    const { router } = await search("ORD-2003");
    await waitFor(() => expect(where(router)).toBe(`/orders/${ORDER_ID}`));
  });

  it("opens Container lookup for a container barcode of an order", async () => {
    const { router } = await search("C00000001", {
      list_orders: () => [{ ...ORDER, placerOrderId: null, accessions: [] }],
    });
    await waitFor(() => expect(router.state.location.search).toBe("?labelCode=C00000001"));
    expect(where(router)).toBe("/containers");
  });

  it("opens Container lookup for a lot's container that belongs to no order", async () => {
    const { router } = await search("LOT-0001", {
      list_orders: () => [],
      find_container: () => ({ ...FOUND, container: container({ labelCode: "LOT-0001" }) }),
    });
    await waitFor(() => expect(router.state.location.search).toBe("?labelCode=LOT-0001"));
  });

  it("opens a scanned container even when a patient matches part of its barcode", async () => {
    const { router } = await search("LOT-0001", {
      list_orders: () => [],
      search_subjects: () => [SUMMARY],
      find_container: () => ({ ...FOUND, container: container({ labelCode: "LOT-0001" }) }),
    });
    await waitFor(() => expect(router.state.location.search).toBe("?labelCode=LOT-0001"));
    expect(where(router)).toBe("/containers");
  });

  it("does not ask for a container barcode when the text has a space", async () => {
    let asked = false;
    const { field } = await search("Test Patient", {
      list_orders: () => [],
      find_container: () => {
        asked = true;
        return notFound();
      },
    });
    await screen.findByRole("dialog", { name: "Search results" });
    expect(asked).toBe(false);
    expect(field.value).toBe("Test Patient");
  });

  it("shows the matching patients under the field and keeps the text", async () => {
    const { user, router, field } = await search("Test", {
      list_orders: () => [],
      search_subjects: () => [SUMMARY],
    });
    const panel = await screen.findByRole("dialog", { name: "Search results" });
    expect(within(panel).getByRole("heading", { name: "Patients" })).toBeTruthy();
    expect(field.value).toBe("Test");
    await user.click(within(panel).getByRole("link", { name: /Patient/ }));
    await waitFor(() => expect(where(router)).toBe(`/patients/${SUMMARY.subjectId}`));
  });

  it("lists the kinds that match, grouped, when several do", async () => {
    await search("ORD-2003", {
      list_orders: () => [ORDER, { ...ORDER, orderId: "other", placerOrderId: "ORD-2003" }],
    });
    const panel = await screen.findByRole("dialog", { name: "Search results" });
    expect(within(panel).getAllByRole("link")).toHaveLength(2);
    expect(within(panel).getByRole("region", { name: "Orders" })).toBeTruthy();
  });

  it("says nothing matched, and keeps the text, when nothing does", async () => {
    const { field } = await search("ZZZ", { list_orders: () => [] });
    const panel = await screen.findByRole("dialog", { name: "Search results" });
    expect(panel.textContent).toContain("No accession, container, patient or order matched");
    expect(field.value).toBe("ZZZ");
  });

  it("searches only the kinds the session may read", async () => {
    const called: string[] = [];
    const view = renderApp("/work-queues", ["accession"], {
      find_container: () => {
        called.push("find_container");
        return FOUND;
      },
      list_orders: () => called.push("list_orders"),
      search_subjects: () => called.push("search_subjects"),
    });
    const field = await screen.findByRole("searchbox", { name: "Scan or search" });
    await view.user.type(field, "C00001234{Enter}");
    await waitFor(() => expect(view.router.state.location.pathname).toBe("/containers"));
    expect(called.filter((name) => name !== "find_container")).toEqual([]);
  });
});
