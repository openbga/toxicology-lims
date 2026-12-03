import { render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { mockCommands } from "@/lib/test/ipc";
import {
  TabIdContext,
  unsavedFormNames,
  useTabsWithUnsavedInput,
  useUnsavedForm,
} from "./unsavedForms";

function Form({ name, when }: { name: string; when: boolean }) {
  useUnsavedForm(name, when);
  return null;
}

describe("unsaved forms", () => {
  it("lists each unsaved form once and tells the shell as it changes", async () => {
    const published: unknown[] = [];
    mockCommands({
      set_unsaved_forms: (args) => {
        published.push((args as { forms: string[] }).forms);
        return null;
      },
    });
    const { rerender, unmount } = render(
      <>
        <Form name="Register patient" when />
        <Form name="Register patient" when />
        <Form name="New order" when={false} />
      </>,
    );
    expect(unsavedFormNames()).toEqual(["Register patient"]);
    rerender(
      <>
        <Form name="Register patient" when />
        <Form name="Register patient" when />
        <Form name="New order" when />
      </>,
    );
    expect(unsavedFormNames()).toEqual(["Register patient", "New order"]);
    unmount();
    expect(unsavedFormNames()).toEqual([]);
    await waitFor(() => expect(published.at(-1)).toEqual([]));
    expect(published).toContainEqual(["Register patient", "New order"]);
  });

  it("marks the tab of a form with unsaved input, until the form is saved or gone", () => {
    mockCommands({ set_unsaved_forms: () => null });
    function Marked() {
      const ids = useTabsWithUnsavedInput();
      return <p>Unsaved in: {[...ids].join(",") || "no tab"}</p>;
    }
    const page = (when: boolean) => (
      <>
        <TabIdContext.Provider value="tab-7">
          <Form name="New order" when={when} />
        </TabIdContext.Provider>
        <Marked />
      </>
    );
    const { rerender } = render(page(true));
    expect(screen.getByText("Unsaved in: tab-7")).toBeTruthy();
    rerender(page(false));
    expect(screen.getByText("Unsaved in: no tab")).toBeTruthy();
  });
});
