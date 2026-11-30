import { MemoryRouter } from "react-router";
import { AuthGate } from "@/features/auth/AuthGate";
import { ListenerStatus } from "@/features/listeners/ListenerStatus";
import { LabTimeZoneContext } from "@/lib/format";
import { lastLabTimeZone } from "@/lib/lastLabTimeZone";
import { AppShell, type ShellStart } from "./AppShell";

/**
 * The app frame for the signed-in person, or the setup, sign-in or lock screen (REQ-IDN-004).
 * The pages run in the frame's tabs, each in its own router, so this sits outside any router.
 */
export function SessionRoot(start: ShellStart) {
  return (
    <AuthGate
      aside={
        <>
          {/* Times in the laboratory's zone as last read here, as the app shows them. The
              analyzer names link to their settings, which need a router; no page is open to
              show them before sign-in. */}
          <MemoryRouter>
            <LabTimeZoneContext.Provider value={lastLabTimeZone()}>
              <ListenerStatus />
            </LabTimeZoneContext.Provider>
          </MemoryRouter>
        </>
      }
    >
      {(session) => <AppShell session={session} {...start} />}
    </AuthGate>
  );
}
