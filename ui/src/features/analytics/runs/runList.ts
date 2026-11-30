import type { RunSummary } from "@/generated/RunSummary";
import type { Status } from "../labels";

const kinds = (run: RunSummary): [number, string][] => [
  [run.patientCount, "patient"],
  [run.controlCount, "control"],
  [run.calibratorCount, "calibrator"],
  [run.blankCount, "blank"],
];

/** The run's positions by kind, such as "1 patient · 1 control"; kinds with none are left out. */
export function positionsText(run: RunSummary): string {
  const parts = kinds(run)
    .filter(([count]) => count > 0)
    .map(([count, noun]) => `${count} ${noun}${count === 1 ? "" : "s"}`);
  return parts.length > 0 ? parts.join(" · ") : "None yet";
}

/**
 * How far the run's QC has been assessed, from the engine's counts: every analyte of the
 * method accepted, some accepted, none assessed, or a rejection (which stays visible whatever
 * else was accepted). `null` while the run has no imported results, since there is nothing
 * to assess yet. "Not assessed" is yellow here because QC review is the next step.
 */
export function runQcStatus(run: RunSummary): Status | null {
  if (run.resultsImportedAt === null) return null;
  if (run.qcRejectedCount > 0) return { label: "Rejected", tone: "danger" };
  if (run.qcAcceptedCount === 0) return { label: "Not assessed", tone: "warning" };
  return {
    label: `${run.qcAcceptedCount} of ${run.qcAnalyteCount} accepted`,
    tone: run.qcAcceptedCount >= run.qcAnalyteCount ? "success" : "warning",
  };
}

/** What the imported results have come to: approved and waiting for technical review. */
export function resultsDetail(run: RunSummary): string {
  const parts = [
    run.resultsApprovedCount > 0 ? `${run.resultsApprovedCount} approved` : null,
    run.resultsWaitingCount > 0 ? `${run.resultsWaitingCount} waiting for review` : null,
  ].filter((part) => part !== null);
  return parts.length > 0 ? parts.join(" · ") : "No results to review";
}
