import { screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { TextInput } from "@/components/FormFields";
import { TEST_SESSION } from "@/features/auth/testSession";
import { CommandDialog } from "./CommandDialog";
import { engineError, mockCommands } from "./test/ipc";
import { renderWithProviders } from "./test/render";

interface Values {
  name: string;
}

function renderDialog(props: Partial<Parameters<typeof CommandDialog<Values, Values, string>>[0]>) {
  const onClose = vi.fn();
  const result = renderWithProviders(
    <CommandDialog<Values, Values, string>
      title="Add synthetic client"
      submitLabel="Add client"
      command={{ name: "create_client", invalidates: [] }}
      defaultValues={{ name: "" }}
      toInput={(values) => ({ name: values.name.trim() })}
      successTitle="Recorded"
      onClose={onClose}
      {...props}
    >
      <TextInput name="name" label="Name" isRequired />
    </CommandDialog>,
  );
  return { ...result, onClose };
}

describe("CommandDialog", () => {
  it("words the notice from the values and the engine's answer", async () => {
    mockCommands({ create_client: () => "client-1" });
    const onDone = vi.fn();
    const { user, onClose } = renderDialog({
      successTitle: (values, id) => `Client ${values.name.trim()} added as ${id}`,
      onDone,
    });
    await user.type(screen.getByRole("textbox", { name: /Name/ }), "Synthetic West");
    await user.click(screen.getByRole("button", { name: "Add client" }));
    expect(await screen.findByText("Client Synthetic West added as client-1")).toBeTruthy();
    expect(onDone).toHaveBeenCalledWith("client-1");
    expect(onClose).toHaveBeenCalled();
  });

  it("titles the engine's refusal with the screen's wording", async () => {
    mockCommands({
      create_client: () => Promise.reject(engineError("conflict", "The code is taken.")),
    });
    const { user, onClose } = renderDialog({ errorTitle: "Not saved" });
    await user.type(screen.getByRole("textbox", { name: /Name/ }), "Synthetic West");
    await user.click(screen.getByRole("button", { name: "Add client" }));
    expect(await screen.findByText("Not saved")).toBeTruthy();
    expect(screen.getByText("The code is taken.")).toBeTruthy();
    expect(onClose).not.toHaveBeenCalled();
  });

  it("shows the self-approval confirmation at once for the author and waits for it", async () => {
    mockCommands({ current_session: () => TEST_SESSION, create_client: () => "client-1" });
    const { user, onClose } = renderDialog({ authorId: TEST_SESSION.userId });
    const checkbox = await screen.findByRole("checkbox", {
      name: "I confirm that no second person reviewed this",
    });
    await user.type(screen.getByRole("textbox", { name: /Name/ }), "Synthetic West");
    expect(screen.getByRole("button", { name: "Add client" })).toHaveProperty("disabled", true);
    await user.click(checkbox);
    await user.click(screen.getByRole("button", { name: "Add client" }));
    expect(onClose).toHaveBeenCalled();
  });

  it("shows no confirmation up front when someone else wrote it", async () => {
    mockCommands({ current_session: () => TEST_SESSION });
    renderDialog({ authorId: "00000000-0000-7000-8000-000000000002" });
    await screen.findByRole("textbox", { name: /Name/ });
    expect(screen.queryByRole("checkbox")).toBeNull();
  });
});
