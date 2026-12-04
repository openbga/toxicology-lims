import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it } from "vitest";
import { ToggleButton } from "./ToggleButton";

function Example() {
  const [on, setOn] = useState(false);
  return (
    <ToggleButton isSelected={on} onChange={setOn}>
      Show retired
    </ToggleButton>
  );
}

describe("ToggleButton", () => {
  it("is announced as pressed only while it is on", async () => {
    const user = userEvent.setup();
    render(<Example />);
    const button = screen.getByRole("button", { name: "Show retired" });
    expect(button.getAttribute("aria-pressed")).toBe("false");
    await user.click(button);
    expect(button.getAttribute("aria-pressed")).toBe("true");
    await user.keyboard("{Enter}");
    expect(button.getAttribute("aria-pressed")).toBe("false");
  });
});
