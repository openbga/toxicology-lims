import { Alert } from "@/components/Alert";
import type { TargetProblem } from "./targetProblem";

/**
 * Why a backup cannot be taken, with the two ways forward when a target's folder was moved or
 * renamed: move it back, or retire the target and add the folder again.
 */
export function TargetProblemNotice({ problem, title }: { problem: TargetProblem; title: string }) {
  if (problem.kind === "none") {
    return (
      <Alert tone="warning" title={title}>
        No backup target has been added. On the Targets tab, add a folder first.
      </Alert>
    );
  }
  return (
    <Alert tone="warning" title={title}>
      <ul>
        {problem.targets.map((target) => (
          <li key={target.targetId}>
            {target.label}: the folder was not found at {target.location}.
          </li>
        ))}
      </ul>
      <p>
        Move the folder back to that path, or retire the target on the Targets tab and add the
        folder again.
      </p>
    </Alert>
  );
}
