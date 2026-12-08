import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { PersonName } from "./PersonName";

describe("PersonName", () => {
  it("adds the username in brackets when it differs from the name", () => {
    render(
      <p data-testid="line">
        <PersonName displayName="Test Administrator" username="admin" />
      </p>,
    );
    expect(screen.getByTestId("line").textContent).toBe("Test Administrator (admin)");
  });

  it("shows the name once when the username is the same text", () => {
    render(
      <p data-testid="line">
        <PersonName displayName="robertdanila" username="robertdanila" />
      </p>,
    );
    expect(screen.getByTestId("line").textContent).toBe("robertdanila");
  });
});
