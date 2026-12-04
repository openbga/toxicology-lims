import { screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { OpenInNewTabContext, useOpenInNewTab } from "./openInNewTab";
import { renderRoutes } from "./test/router";

function Opener() {
  const open = useOpenInNewTab();
  return (
    <button type="button" onClick={() => open("/somewhere")}>
      Open
    </button>
  );
}

describe("useOpenInNewTab", () => {
  it("asks the window for a new tab when it has tabs", async () => {
    const openTab = vi.fn();
    const { user } = renderRoutes(
      [
        {
          path: "/",
          element: (
            <OpenInNewTabContext.Provider value={openTab}>
              <Opener />
            </OpenInNewTabContext.Provider>
          ),
        },
      ],
      "/",
    );
    await user.click(await screen.findByRole("button", { name: "Open" }));
    expect(openTab).toHaveBeenCalledWith("/somewhere");
  });

  it("opens the page in place without the window's tabs", async () => {
    const { user } = renderRoutes([{ path: "/", element: <Opener /> }], "/");
    await user.click(await screen.findByRole("button", { name: "Open" }));
    expect(await screen.findByText("Navigated to /somewhere")).toBeTruthy();
  });
});
