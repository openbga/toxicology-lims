import type { ExitExportView } from "@/generated/ExitExportView";
import { sizeText } from "../labels";

// What the Exit export page says about an export, in words. Nothing here decides a state: an
// unknown failure code shows as received.

const FAILURES: Record<string, string> = {
  folder_unusable: "The folder could not be used",
  snapshot_failed: "The database copy could not be written or read",
  snapshot_not_intact: "The database copy failed its integrity check; the database may be damaged",
  artifact_listing_failed: "A stored file could not be listed or read",
  write_failed: "The drive is full or was removed while writing",
  readback_mismatch: "A file read back differs from the manifest",
};

/**
 * Why an export did not produce a package, in words; `null` for one that did or is still
 * running. An interrupted export has no failure code: the app stopped under it.
 */
export function failureText(row: Pick<ExitExportView, "state" | "failureCode">): string | null {
  if (row.state === "interrupted") return "The app was closed or stopped before it finished";
  if (row.state !== "failed") return null;
  if (row.failureCode === null) return "The export failed";
  return FAILURES[row.failureCode] ?? `The export failed (${row.failureCode})`;
}

/** What `Finished` adds to the time, by state. */
export function finishedNote(state: string): string {
  switch (state) {
    case "succeeded":
      return "read back and verified";
    case "failed":
      return "failed; no package was kept";
    case "interrupted":
      return "stopped; no package was kept";
    default:
      return "not finished yet";
  }
}

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

/** `7.5 MiB · 75 files`; a dash for an export that wrote nothing. */
export function packageSize(row: Pick<ExitExportView, "databaseBytes" | "artifactCount">): string {
  if (row.databaseBytes === null || row.artifactCount === null) return "—";
  return `${sizeText(row.databaseBytes)} · ${plural(row.artifactCount, "file", "files")}`;
}

/** `about 30 MiB`: a size the engine estimated, without a needless `.0`. */
export const aboutSize = (bytes: number): string => `about ${sizeText(bytes).replace(".0 ", " ")}`;

/** `1 min 12 s`: from requested to finished; a dash while it is not finished. */
export function tookText(requestedAt: string, finishedAt: string | null): string {
  if (finishedAt === null) return "—";
  const seconds = Math.max(
    0,
    Math.round((Date.parse(finishedAt) - Date.parse(requestedAt)) / 1000),
  );
  if (seconds < 60) return `${seconds} s`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} min ${seconds % 60} s`;
  return `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
}

/** What changed since the last verified export, such as `212 audit events, 3 reports`. */
export function changesText(auditEvents: number, reports: number): string {
  if (auditEvents === 0 && reports === 0) return "Nothing";
  return `${plural(auditEvents, "audit event", "audit events")}, ${plural(reports, "report", "reports")}`;
}
