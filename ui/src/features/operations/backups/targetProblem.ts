import type { TargetView } from "@/generated/TargetView";

/** What the folder of a target that cannot be reached is called: a drive or a folder. */
export function unavailableState(target: TargetView): string {
  return target.kind === "removable" ? "Not connected" : "Folder not found";
}

/**
 * What to do about a target that cannot be reached: plug a removable drive back in; for a
 * folder, move it back to its path, or retire the target and add the folder again.
 */
export function unavailableAdvice(target: TargetView): string {
  return target.kind === "removable"
    ? "Connect the drive again, then refresh."
    : "Move the folder back to that path, or retire the target and add the folder again.";
}

/** Why a target cannot be reached, with where it is expected. */
export function unavailableReason(target: TargetView): string {
  return target.kind === "removable"
    ? `the drive is not connected (expected at ${target.location})`
    : `the folder was not found at ${target.location}`;
}

/** Active targets that take backups, and which of them can be reached now. */
function backupTargets(targets: readonly TargetView[]) {
  const active = targets.filter((t) => !t.retired && t.purpose === "backup_and_anchors");
  return { active, reachable: active.filter((t) => t.available) };
}

/**
 * Why no backup can be taken now, or `null` when one can, or while the targets are unknown:
 * no target at all, or targets whose folder cannot be reached.
 */
export type TargetProblem = { kind: "none" } | { kind: "unreachable"; targets: TargetView[] };

export function targetProblem(targets: readonly TargetView[] | undefined): TargetProblem | null {
  if (!targets) return null;
  const { active, reachable } = backupTargets(targets);
  if (reachable.length > 0) return null;
  return active.length === 0 ? { kind: "none" } : { kind: "unreachable", targets: active };
}

/** The unreachable target's newest verified copy, shown when no reachable target has one. */
export function newestUnreachableCopy(
  targets: readonly TargetView[] | undefined,
): { at: string; label: string } | null {
  let newest: { at: string; label: string } | null = null;
  for (const target of targets ?? []) {
    if (target.retired || target.available || !target.lastVerifiedAt) continue;
    if (!newest || target.lastVerifiedAt > newest.at) {
      newest = { at: target.lastVerifiedAt, label: target.label };
    }
  }
  return newest;
}
