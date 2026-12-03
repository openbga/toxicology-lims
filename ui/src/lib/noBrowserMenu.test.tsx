import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { useNoBrowserMenu } from "./noBrowserMenu";

function Window() {
  useNoBrowserMenu();
  return (
    <div>
      <a href="/interfaces/logs">Logs</a>
      <p>Plain text</p>
      <input aria-label="Order number" />
      <textarea aria-label="Comment" />
      <input type="checkbox" aria-label="Confirmed" />
    </div>
  );
}

describe("useNoBrowserMenu", () => {
  it("does not show the browser menu on links or other content", () => {
    render(<Window />);
    // `fireEvent` returns false when the event's default action was cancelled.
    expect(fireEvent.contextMenu(screen.getByRole("link", { name: "Logs" }))).toBe(false);
    expect(fireEvent.contextMenu(screen.getByText("Plain text"))).toBe(false);
    expect(fireEvent.contextMenu(screen.getByRole("checkbox", { name: "Confirmed" }))).toBe(false);
  });

  it("keeps the usual Cut / Copy / Paste menu in text fields", () => {
    render(<Window />);
    expect(fireEvent.contextMenu(screen.getByRole("textbox", { name: "Order number" }))).toBe(true);
    expect(fireEvent.contextMenu(screen.getByRole("textbox", { name: "Comment" }))).toBe(true);
  });

  it("stops suppressing once the window is gone", () => {
    const { unmount } = render(<Window />);
    unmount();
    expect(fireEvent.contextMenu(document.body)).toBe(true);
  });
});
