import { screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { SessionInfo } from "@/generated/SessionInfo";
import { expectNoA11yViolations } from "@/lib/test/a11y";
import { engineError, mockCommands } from "@/lib/test/ipc";
import { renderRoutes } from "@/lib/test/router";
import { useUnsavedForm } from "@/lib/unsavedForms";
import { AuthGate } from "./AuthGate";
import { TEST_SESSION } from "./testSession";
import { UserMenu } from "./UserMenu";

const NEW_PASSWORD = "synthetic-new-password";

function renderMenu() {
  return renderRoutes(
    [{ path: "/", element: <AuthGate>{(session) => <UserMenu session={session} />}</AuthGate> }],
    "/",
  );
}

type User = ReturnType<typeof renderMenu>["user"];

function UnsavedOrder() {
  useUnsavedForm("New order", true);
  return null;
}

async function choose(user: User, item: string) {
  await user.click(await screen.findByRole("button", { name: "Signed in as Test Analyst" }));
  await user.click(await screen.findByRole("menuitem", { name: item }));
}

async function changePassword(user: User, current: string) {
  await choose(user, "Change password");
  const dialog = await screen.findByRole("dialog", { name: "Change password" });
  await user.type(screen.getByLabelText(/^Current password/), current);
  await user.type(screen.getByLabelText(/^New password/), NEW_PASSWORD);
  await user.type(screen.getByLabelText(/^Confirm new password/), NEW_PASSWORD);
  await user.click(within(dialog).getByRole("button", { name: "Change password" }));
  return dialog;
}

describe("UserMenu", () => {
  it("offers key management without a password-change action for key accounts", async () => {
    mockCommands({
      current_session: () => TEST_SESSION,
      get_authentication_status: () => ({
        method: "security_key",
        credentials: [],
        recoveryAvailable: true,
      }),
    });
    const { user } = renderMenu();
    await user.click(await screen.findByRole("button", { name: "Signed in as Test Analyst" }));
    expect(screen.queryByRole("menuitem", { name: "Change password" })).toBeNull();
    expect(screen.getByRole("menuitem", { name: "Security keys" })).toBeTruthy();
  });
  it("shows who is signed in", async () => {
    mockCommands({ current_session: () => TEST_SESSION });
    const { container } = renderMenu();
    // The initials beside the name are decorative, so the button's name is unchanged.
    expect(await screen.findByRole("button", { name: "Signed in as Test Analyst" })).toBeTruthy();
    await expectNoA11yViolations(container);
  });

  it("names the person and their roles at the top of the menu, not as an item (#4869)", async () => {
    mockCommands({
      current_session: () => ({
        ...TEST_SESSION,
        roles: ["accessioner", "analyst"],
        roleLabels: ["Accessioner", "Analyst"],
      }),
    });
    const { user } = renderMenu();
    await user.click(await screen.findByRole("button", { name: "Signed in as Test Analyst" }));
    const menu = await screen.findByRole("menu", {
      description: "Test Analyst Accessioner, Analyst",
    });
    expect(within(menu).queryByText("Accessioner, Analyst")).toBeNull();
    expect(screen.getByText("Accessioner, Analyst")).toBeTruthy();
    await expectNoA11yViolations(document.body);
  });

  it("says All roles when the person holds every role (#4869)", async () => {
    const roles = [
      "accessioner",
      "analyst",
      "technical_reviewer",
      "releaser",
      "quality_manager",
      "billing",
      "auditor",
      "administrator",
    ] as const;
    mockCommands({
      current_session: () => ({ ...TEST_SESSION, roles: [...roles], roleLabels: [...roles] }),
    });
    const { user } = renderMenu();
    await user.click(await screen.findByRole("button", { name: "Signed in as Test Analyst" }));
    expect(await screen.findByText("All roles")).toBeTruthy();
  });

  it("offers the account actions and About this app in one menu, from the keyboard", async () => {
    mockCommands({ current_session: () => TEST_SESSION });
    const { user } = renderMenu();
    const trigger = await screen.findByRole("button", { name: "Signed in as Test Analyst" });
    expect(screen.queryByRole("menu")).toBeNull();
    await user.tab();
    expect(document.activeElement).toBe(trigger);
    await user.keyboard("{Enter}");
    const menu = await screen.findByRole("menu", { name: "Signed in as Test Analyst" });
    expect(
      within(menu)
        .getAllByRole("menuitem")
        .map((item) => item.textContent),
    ).toEqual([
      "Change display name",
      "Change password",
      "Security keys",
      "Unlock PIN settings",
      "About this app",
      "Lock now",
      "Sign out",
    ]);
    const security = within(menu).getByRole("group", { name: "Account security" });
    expect(within(security).getAllByRole("menuitem")).toHaveLength(3);
    await expectNoA11yViolations(document.body);
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
    await waitFor(() => expect(document.activeElement).toBe(trigger));
  });

  it("changes the person's own display name with a reason, and the menu shows it at once", async () => {
    let session: SessionInfo = TEST_SESSION;
    const change = vi.fn(() => {
      session = { ...TEST_SESSION, displayName: "Test Analyst Two" };
      return session;
    });
    mockCommands({ current_session: () => session, change_display_name: change });
    const { user } = renderMenu();
    await choose(user, "Change display name");
    const dialog = await screen.findByRole("dialog", { name: "Change display name" });
    const name = within(dialog).getByRole("textbox", { name: /Display name/ });
    expect(name).toHaveProperty("value", "Test Analyst");
    await user.clear(name);
    await user.type(name, "Test Analyst Two");
    await user.type(within(dialog).getByRole("textbox", { name: /Reason/ }), "Preferred spelling");
    await user.click(within(dialog).getByRole("button", { name: "Change display name" }));
    expect(await screen.findByText("Display name changed to Test Analyst Two")).toBeTruthy();
    expect(change).toHaveBeenCalledWith({
      input: {
        userId: TEST_SESSION.userId,
        expectedRevision: null,
        displayName: "Test Analyst Two",
        reason: "Preferred spelling",
      },
    });
    expect(
      await screen.findByRole("button", { name: "Signed in as Test Analyst Two" }),
    ).toBeTruthy();
  });

  it("opens About this app", async () => {
    mockCommands({ current_session: () => TEST_SESSION });
    const { user } = renderMenu();
    await choose(user, "About this app");
    expect(await screen.findByText("Navigated to /about")).toBeTruthy();
  });

  it("shows the running version after About this app and copies it, staying open (#4584, #4745, #4868)", async () => {
    mockCommands({
      current_session: () => TEST_SESSION,
      app_info: () => ({ appVersion: "0.1.2-nightly.20261103.24" }),
    });
    const { user } = renderMenu();
    await user.click(await screen.findByRole("button", { name: "Signed in as Test Analyst" }));
    const item = await screen.findByRole("menuitem", {
      name: "Copy version 0.1.2-nightly.20261103.24",
    });
    const items = screen.getAllByRole("menuitem");
    expect(items.map((row) => row.textContent).slice(-4)).toEqual([
      "About this app",
      "Version 0.1.2-nightly.20261103.24",
      "Lock now",
      "Sign out",
    ]);
    expect(items.at(-3)).toBe(item);
    expect(item.textContent).toBe("Version 0.1.2-nightly.20261103.24");
    await expectNoA11yViolations(document.body);
    await user.click(item);
    const copied = await screen.findByRole("menuitem", {
      name: "Version 0.1.2-nightly.20261103.24 copied",
    });
    expect(copied.textContent).toBe("Version 0.1.2-nightly.20261103.24Copied");
    expect(await navigator.clipboard.readText()).toBe("0.1.2-nightly.20261103.24");
    expect(
      await screen.findByRole(
        "menuitem",
        { name: "Copy version 0.1.2-nightly.20261103.24" },
        { timeout: 3000 },
      ),
    ).toBeTruthy();
  });

  it("enables and disables the personal PIN from the menu and refreshes its status", async () => {
    let enabled = false;
    mockCommands({
      current_session: () => TEST_SESSION,
      get_unlock_pin_status: () => ({ enabled, attemptsRemaining: enabled ? 5 : 0 }),
      set_unlock_pin: () => {
        enabled = true;
        return null;
      },
      disable_unlock_pin: () => {
        enabled = false;
        return null;
      },
    });
    const { user } = renderMenu();
    await choose(user, "Unlock PIN settings");
    await user.click(await screen.findByRole("button", { name: "Enable PIN" }));
    await user.type(screen.getByLabelText(/^New unlock PIN/), "042759");
    await user.type(screen.getByLabelText(/^Confirm unlock PIN/), "042759");
    await user.type(screen.getByLabelText(/^Your password/), "synthetic-password");
    await user.click(screen.getByRole("button", { name: "Enable PIN" }));
    await screen.findByText("Unlock PIN enabled");
    await choose(user, "Unlock PIN settings");
    await user.click(await screen.findByRole("button", { name: "Disable PIN" }));
    await user.type(screen.getByLabelText(/^Your password/), "synthetic-password");
    await user.click(screen.getByRole("button", { name: "Disable PIN" }));
    await screen.findByText("Unlock PIN disabled");
    await choose(user, "Unlock PIN settings");
    expect(await screen.findByRole("button", { name: "Enable PIN" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Disable PIN" })).toBeNull();
  });

  it("locks the session and shows the lock screen", async () => {
    let session: SessionInfo = TEST_SESSION;
    mockCommands({
      current_session: () => session,
      lock_session: () => {
        session = { ...TEST_SESSION, locked: true };
        return null;
      },
    });
    const { user } = renderMenu();
    await choose(user, "Lock now");
    expect(await screen.findByRole("heading", { name: "Session locked" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Signed in as Test Analyst" })).toBeNull();
  });

  it("signs out to the sign-in screen", async () => {
    let session: SessionInfo | null = TEST_SESSION;
    mockCommands({
      current_session: () => session,
      setup_status: () => ({ needsAdministrator: false }),
      sign_out: () => {
        session = null;
        return null;
      },
    });
    const { user } = renderMenu();
    await choose(user, "Sign out");
    expect(await screen.findByRole("heading", { name: "Sign in" })).toBeTruthy();
  });

  it("asks before signing out with an unsaved form, Cancel first (#4585)", async () => {
    let session: SessionInfo | null = TEST_SESSION;
    const signOut = vi.fn(() => {
      session = null;
      return null;
    });
    mockCommands({
      current_session: () => session,
      setup_status: () => ({ needsAdministrator: false }),
      sign_out: signOut,
      set_unsaved_forms: () => null,
    });
    const { user } = renderRoutes(
      [
        {
          path: "/",
          element: (
            <AuthGate>
              {(signedIn) => (
                <>
                  <UserMenu session={signedIn} />
                  <UnsavedOrder />
                </>
              )}
            </AuthGate>
          ),
        },
      ],
      "/",
    );
    await choose(user, "Sign out");
    const dialog = await screen.findByRole("alertdialog", { name: "Leave without saving?" });
    expect(dialog.textContent).toContain("You have unsaved changes in New order.");
    expect(within(dialog).getByRole("button", { name: "Cancel" })).toBe(document.activeElement);
    await user.keyboard("{Enter}");
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(signOut).not.toHaveBeenCalled();
    await choose(user, "Sign out");
    await user.click(await screen.findByRole("button", { name: "Sign out without saving" }));
    expect(await screen.findByRole("heading", { name: "Sign in" })).toBeTruthy();
    expect(signOut).toHaveBeenCalledOnce();
  });

  it("stays signed in and says so when the engine refuses to sign out", async () => {
    mockCommands({
      current_session: () => TEST_SESSION,
      sign_out: () =>
        Promise.reject(engineError("internal", "The app could not complete the action.")),
    });
    const { user } = renderMenu();
    await choose(user, "Sign out");
    expect(await screen.findByText("The session did not change")).toBeTruthy();
    expect(screen.getByText("Test Analyst")).toBeTruthy();
  });

  it("changes the person's own password", async () => {
    const change = vi.fn(() => null);
    mockCommands({ current_session: () => TEST_SESSION, change_password: change });
    const { user } = renderMenu();
    const dialog = await changePassword(user, "synthetic-password");
    await expectNoA11yViolations(document.body);
    expect(await screen.findByText("Your password was changed")).toBeTruthy();
    expect(dialog.isConnected).toBe(false);
    expect(change).toHaveBeenCalledWith({
      input: { currentPassword: "synthetic-password", newPassword: NEW_PASSWORD },
    });
  });

  it("shows a wrong current password on its field and clears it (validation)", async () => {
    mockCommands({
      current_session: () => TEST_SESSION,
      change_password: () =>
        Promise.reject(
          engineError("validation", "Check the highlighted fields.", {
            fieldErrors: [
              {
                field: "currentPassword",
                code: "incorrect",
                message: "The current password is incorrect.",
              },
            ],
          }),
        ),
    });
    const { user } = renderMenu();
    await changePassword(user, "wrong-password");
    const current = screen.getByLabelText<HTMLInputElement>(/^Current password/);
    await waitFor(() => expect(current.value).toBe(""));
    expect(document.activeElement).toBe(current);
    expect(current.getAttribute("aria-invalid")).toBe("true");
    expect(screen.getByText("The current password is incorrect.")).toBeTruthy();
    expect(screen.getByRole("dialog", { name: "Change password" })).toBeTruthy();
    expect(screen.getByText("Test Analyst")).toBeTruthy();
    expect(screen.getByLabelText<HTMLInputElement>(/^New password/).value).toBe(NEW_PASSWORD);
  });

  it("applies the Appearance choice at once and remembers it for this account", async () => {
    const themes: unknown[] = [];
    mockCommands({
      current_session: () => TEST_SESSION,
      set_window_theme: (args) => {
        themes.push(args);
        return null;
      },
    });
    const { user } = renderMenu();
    await user.click(await screen.findByRole("button", { name: "Signed in as Test Analyst" }));
    const choices = within(await screen.findByRole("group", { name: "Appearance" }));
    expect(
      choices.getAllByRole("menuitemradio").map((item) => [item.textContent, item.ariaChecked]),
    ).toEqual([
      ["Light", "false"],
      ["Dark", "false"],
      ["System", "true"],
    ]);
    await user.click(choices.getByRole("menuitemradio", { name: "Dark" }));
    await waitFor(() => expect(document.documentElement.dataset.theme).toBe("dark"));
    expect(themes.at(-1)).toEqual({ theme: "dark" });
    expect(localStorage.getItem(`vibe-tox.appearance-v1.${TEST_SESSION.userId}`)).toBe("dark");
    // Kept as this computer's last appearance too: the sign-in screen's at the next start (#4789).
    expect(localStorage.getItem("vibe-tox.appearance-v1.last")).toBe("dark");
    localStorage.clear();
  });
});
