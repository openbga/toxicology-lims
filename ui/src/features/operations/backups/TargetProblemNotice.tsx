import { Alert } from "@/components/Alert";
import { type TargetProblem, unavailableAdvice, unavailableReason } from "./targetProblem";

/**
 * Why a backup cannot be taken, and what to do about each target that cannot be reached: plug a
 * drive back in, or move the folder back or retire the target and add the folder again.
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
            {target.label}: {unavailableReason(target)}. {unavailableAdvice(target)}
          </li>
        ))}
      </ul>
    </Alert>
  );
}
