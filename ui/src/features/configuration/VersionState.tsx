import { StatusBadge } from "@/components/StatusBadge";

/** The engine's version numbers of a versioned catalog record, from its directory row. */
export interface VersionNumbers {
  versionInEffect: number | null;
  draftVersion: number | null;
}

/**
 * "v3 in effect, v4 awaiting approval", "v1 awaiting approval" or "No version in effect".
 * Both numbers come from the engine; nothing here decides which version is in effect.
 */
export function versionStateText({ versionInEffect, draftVersion }: VersionNumbers): string {
  const inEffect = versionInEffect === null ? null : `v${versionInEffect} in effect`;
  const draft = draftVersion === null ? null : `v${draftVersion} awaiting approval`;
  if (inEffect && draft) return `${inEffect}, ${draft}`;
  return inEffect ?? draft ?? "No version in effect";
}

/** A warning while a draft awaits approval, else green for a version in effect, else neutral. */
function versionStateTone({ versionInEffect, draftVersion }: VersionNumbers) {
  if (draftVersion !== null) return "warning";
  return versionInEffect === null ? "neutral" : "success";
}

export function VersionState({ record }: { record: VersionNumbers }) {
  return <StatusBadge tone={versionStateTone(record)}>{versionStateText(record)}</StatusBadge>;
}
