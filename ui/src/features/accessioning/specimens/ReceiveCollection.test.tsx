import { screen } from "@testing-library/react";
import { FormProvider, useForm } from "react-hook-form";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LabTimeZoneContext } from "@/lib/format";
import { renderWithProviders } from "@/lib/test/render";
import { type AccessionFormValues, EMPTY_RECEIPT } from "./accessionValues";
import { ReceiveCollection } from "./ReceiveCollection";

/** The laboratory is on Europe/Bucharest (UTC+2 in November); the clock reads 11:54 there. */
const NOW = new Date("2026-11-27T09:54:00Z");

function Harness({ zone = "Europe/Bucharest" }: { zone?: string | null }) {
  const form = useForm<AccessionFormValues>({ defaultValues: EMPTY_RECEIPT });
  const [date, time, timeZone] = form.watch(["collectedDate", "collectedTime", "timeZone"]);
  return (
    <LabTimeZoneContext.Provider value={zone}>
      <FormProvider {...form}>
        <ReceiveCollection />
        <output>{`${date}|${time}|${timeZone}`}</output>
      </FormProvider>
    </LabTimeZoneContext.Provider>
  );
}

const nowButton = () => screen.queryByRole("button", { name: "Set date and time to now" });

describe("ReceiveCollection (REQ-SPC-002)", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"], now: NOW });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("fills today's date, the site's time and the laboratory zone only when pressed", async () => {
    const { user, container } = renderWithProviders(<Harness />);
    expect(container.querySelector("output")?.textContent).toBe("||");
    await user.click(nowButton() as HTMLElement);
    expect(container.querySelector("output")?.textContent).toBe(
      "2026-11-27|11:54|Europe/Bucharest",
    );
    // The values can be changed afterwards.
    expect(screen.getByRole("textbox", { name: /^Collection time/ })).toHaveProperty(
      "disabled",
      false,
    );
  });

  it("is not offered when the time or the date is not on the requisition, or no zone is known", async () => {
    const { user } = renderWithProviders(<Harness />);
    await user.click(screen.getByRole("checkbox", { name: "Time not on the requisition" }));
    expect(nowButton()).toBeNull();
    await user.click(screen.getByRole("checkbox", { name: "Time not on the requisition" }));
    expect(nowButton()).not.toBeNull();
    await user.click(screen.getByRole("checkbox", { name: "Date not on the requisition" }));
    expect(nowButton()).toBeNull();
  });

  it("is not offered without a laboratory zone while no zone is chosen", () => {
    renderWithProviders(<Harness zone={null} />);
    expect(nowButton()).toBeNull();
  });

  it("opens a labelled time panel whose Now is the site's clock and which stops there today", async () => {
    const { user, container } = renderWithProviders(<Harness />);
    await user.click(nowButton() as HTMLElement);
    await user.clear(screen.getByRole("textbox", { name: /^Collection time/ }));
    await user.click(screen.getByRole("button", { name: "Choose the collection time" }));
    expect(await screen.findByText("Collection time", { selector: "p" })).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Now" }));
    await user.click(screen.getByRole("button", { name: /^Increase minute/i }));
    await user.click(screen.getByRole("button", { name: "Set 11:54" }));
    expect(container.querySelector("output")?.textContent).toBe(
      "2026-11-27|11:54|Europe/Bucharest",
    );
  });

  it("offers Today in the date calendar, in the laboratory's zone", async () => {
    const { user, container } = renderWithProviders(<Harness />);
    await user.click(screen.getByRole("button", { name: "Choose the collection date" }));
    await user.click(await screen.findByRole("button", { name: "Today" }));
    expect(container.querySelector("output")?.textContent).toBe("2026-11-27||");
  });
});
