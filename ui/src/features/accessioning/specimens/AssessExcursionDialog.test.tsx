import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { ExcursionView } from "@/generated/ExcursionView";
import { engineError, mockCommands } from "@/lib/test/ipc";
import { renderWithProviders } from "@/lib/test/render";
import { AssessExcursionDialog } from "./AssessExcursionDialog";

const excursion = {
  excursionId: "exc-1",
  revision: 1,
  description: "Door left open",
} as unknown as ExcursionView;

async function findBarcode(error: ReturnType<typeof engineError>) {
  mockCommands({ find_container: () => Promise.reject(error) });
  const { user } = renderWithProviders(
    <AssessExcursionDialog excursion={excursion} onClose={() => undefined} />,
  );
  await user.click(screen.getByRole("button", { name: /Assessment outcome/ }));
  await user.click(
    await screen.findByRole("option", { name: "Place holds on identified containers" }),
  );
  await user.type(screen.getByRole("textbox", { name: /Affected container barcode/ }), "C99999999");
  await user.click(screen.getByRole("button", { name: "Find affected container" }));
}

describe("Assess storage excursion", () => {
  it("says a barcode matches no container, without Support reference or Try again", async () => {
    await findBarcode(engineError("not_found", "The container was not found."));
    expect(await screen.findByText("No container has the barcode C99999999")).toBeTruthy();
    expect(screen.getByText("Check the label and scan again.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
    expect(screen.queryByText("corr-test-0001")).toBeNull();
    expect(
      (screen.getByRole("textbox", { name: /Affected container barcode/ }) as HTMLInputElement)
        .value,
    ).toBe("C99999999");
  });

  it("keeps the support reference and Try again for a real loading failure", async () => {
    await findBarcode(engineError("internal", "The lookup failed."));
    expect(await screen.findByText("The lookup failed.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Try again" })).toBeTruthy();
  });
});
