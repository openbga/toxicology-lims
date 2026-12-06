import { Copy, FolderOpen } from "lucide-react";
import { useContext } from "react";
import { Link } from "react-router";
import { Button } from "@/components/Button";
import { DetailPanel } from "@/components/DetailPanel";
import { Facts } from "@/components/Facts";
import { StatusBadge } from "@/components/StatusBadge";
import { Timestamp } from "@/components/Timestamp";
import type { ExitExportView } from "@/generated/ExitExportView";
import { formatShortReceived, LabTimeZoneContext } from "@/lib/format";
import styles from "@/styles/layout.module.css";
import { jobState, sizeText } from "../labels";
import { Person } from "../Person";
import exportStyles from "./exitExport.module.css";
import { failureText, finishedNote } from "./exitExportText";
import { auditPath, type useExitExportActions } from "./useExitExportActions";

interface ExitExportPanelProps {
  row: ExitExportView;
  actions: ReturnType<typeof useExitExportActions>;
  onClose: () => void;
  onPrevious: (() => void) | undefined;
  onNext: (() => void) | undefined;
}

/** What a written package holds: the database and stored files, and the files around them. */
function contents(row: ExitExportView): string {
  if (row.databaseBytes === null || row.artifactCount === null) return "Nothing was written";
  return [
    `Database ${sizeText(row.databaseBytes)}`,
    `${row.artifactCount} stored ${row.artifactCount === 1 ? "file" : "files"}`,
    "audit anchors",
    "data dictionary",
    "independent verifier",
  ].join(" · ");
}

/**
 * One exit export beside its list: the values needed to find and check the package later,
 * in full and ready to copy.
 */
export function ExitExportPanel({ row, actions, ...navigation }: ExitExportPanelProps) {
  const zone = useContext(LabTimeZoneContext);
  const shown = jobState(row.state);
  const failure = failureText(row);
  return (
    <DetailPanel
      identifier={`Exit export · ${formatShortReceived(row.requestedAt, zone, new Date())}`}
      status={<StatusBadge tone={shown.tone}>{shown.label}</StatusBadge>}
      actions={
        <>
          {row.folderPath !== null && (
            <Button variant="primary" onPress={() => actions.openFolder(row)}>
              <FolderOpen aria-hidden="true" />
              Open folder
            </Button>
          )}
          {row.manifestSha256 !== null && (
            <Button variant="secondary" onPress={() => actions.copyHash(row)}>
              <Copy aria-hidden="true" />
              Copy SHA-256
            </Button>
          )}
        </>
      }
      {...navigation}
    >
      <div className={styles.stack}>
        <Facts
          items={[
            {
              label: "Folder",
              value: row.folderPath ?? `${row.folderLabel} (the full path was not kept)`,
            },
            { label: "Package", value: row.packageName ?? "Not written" },
            { label: "Contents", value: contents(row) },
            {
              label: "Manifest SHA-256",
              value: row.manifestSha256 ? (
                <span className={styles.code}>{row.manifestSha256}</span>
              ) : (
                "None"
              ),
            },
            {
              label: "Requested",
              value: (
                <>
                  <Timestamp seconds value={row.requestedAt} /> by{" "}
                  <Person id={row.requestedBy} display={row.requestedByDisplay} />
                </>
              ),
            },
            {
              label: "Finished",
              value: row.finishedAt ? (
                <>
                  <Timestamp seconds value={row.finishedAt} /> · {finishedNote(row.state)}
                </>
              ) : (
                finishedNote(row.state)
              ),
            },
            ...(failure
              ? [
                  {
                    label: "Failure",
                    value: <span className={exportStyles.failure}>{failure}</span>,
                  },
                ]
              : []),
            { label: "Reason", value: row.reason ?? "Not kept here; see the audit trail" },
            ...(actions.canAudit
              ? [{ label: "Audit", value: <Link to={auditPath(row)}>View in audit trail</Link> }]
              : []),
          ]}
        />
        <p className={styles.hint}>
          To check the package without this app, run the verifier in the package folder; it compares
          every file with the manifest.
        </p>
      </div>
    </DetailPanel>
  );
}
