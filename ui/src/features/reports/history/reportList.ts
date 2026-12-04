import type { Tone } from "@/components/tones";
import type { ReportSummary } from "../contract";
import { RELATIONSHIP } from "../labels";

/** The report's patient as `Family, Given`; the birth date and identifiers follow it. */
export const patientName = (report: ReportSummary) =>
  report.subject.givenNames
    ? `${report.subject.familyName}, ${report.subject.givenNames}`
    : report.subject.familyName;

/** "2 · Correction": the revision number and what the revision is. */
export const revisionText = (report: ReportSummary) =>
  `${report.latestRevisionNo} · ${RELATIONSHIP[report.relationship]}`;

/**
 * How far delivery has come, from the engine's counts: the blocked reason (red) when an
 * obligation cannot be used, otherwise "N of M handed off", green once every obligation that
 * is still owed has a hand-off and yellow until then. A blocked reason is split: the badge
 * says "Blocked" and `detail` holds the reason, for a second line; `full` is the whole text.
 * `null` when nothing is owed, such as a withdrawn report whose obligations are closed.
 * "Handed off" is staff attestation, never proof of receipt (REQ-RPT-011).
 */
export function deliveryStatus(
  report: ReportSummary,
): { label: string; tone: Tone; detail?: string; full: string } | null {
  const { owed, handedOff, blocked } = report.delivery;
  if (blocked !== null) {
    // "Blocked: destination reported wrong" is too long for the badge: the badge says
    // "Blocked" and the reason goes under it.
    const [label = blocked, ...reason] = blocked.split(": ");
    const text = reason.join(": ");
    const detail = text ? `${text.charAt(0).toUpperCase()}${text.slice(1)}` : undefined;
    return { label, tone: "danger", detail, full: blocked };
  }
  if (owed === 0) return null;
  return {
    label: `${handedOff} of ${owed} handed off`,
    tone: handedOff === owed ? "success" : "warning",
    full: `${handedOff} of ${owed} handed off`,
  };
}
