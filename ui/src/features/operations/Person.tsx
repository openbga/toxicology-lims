import { ACCOUNT_ID, usePersonText } from "@/lib/person";

const UNNAMED = "another user";

/**
 * Who did something, from the principal ID and the display name the engine resolved, the
 * signed-in person included. Without a name, "another user" for an account that can no longer be
 * named; the ID itself says nothing to a reader, so it never shows. A system actor (an ID that is
 * not an account, such as `sign-in-screen` during first-run setup) shows as `system` where the
 * screen gives it, as the Audit trail names it.
 */
export function Person({
  id,
  display,
  system,
}: {
  id: string;
  display?: string | undefined;
  system?: string;
}) {
  const text = usePersonText(UNNAMED)(id, display);
  return system && text === UNNAMED && !ACCOUNT_ID.test(id) ? system : text;
}
