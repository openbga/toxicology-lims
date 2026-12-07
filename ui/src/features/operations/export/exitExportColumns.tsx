import type { DataGridColumn } from "@/components/DataGrid";
import { StatusBadge } from "@/components/StatusBadge";
import { Timestamp } from "@/components/Timestamp";
import type { ExitExportView } from "@/generated/ExitExportView";
import { jobState } from "../labels";
import { Person } from "../Person";
import styles from "./exitExport.module.css";
import { failureText, packageSize, tookText } from "./exitExportText";

function State({ state }: { state: string }) {
  const shown = jobState(state);
  return <StatusBadge tone={shown.tone}>{shown.label}</StatusBadge>;
}

/**
 * The exports' columns; `zone` is the laboratory zone's name, said once in the Requested
 * header so the times are short. The package name and SHA-256 are in the side panel, where
 * they are shown in full and can be copied.
 */
export function exitExportColumns(zone: string): readonly DataGridColumn<ExitExportView>[] {
  return [
    {
      id: "requested",
      header: `Requested (${zone})`,
      identifier: true,
      cell: (row) => <Timestamp short value={row.requestedAt} />,
      sortValue: (row) => row.requestedAt,
      width: 150,
    },
    {
      id: "by",
      header: "By",
      cell: (row) => <Person id={row.requestedBy} display={row.requestedByDisplay} />,
      width: 150,
    },
    { id: "state", header: "State", cell: (row) => <State state={row.state} />, width: 130 },
    {
      id: "folder",
      header: "Folder",
      cell: (row) => row.folderPath ?? row.folderLabel,
      wrap: true,
    },
    { id: "size", header: "Size", cell: packageSize, width: 150 },
    {
      id: "took",
      header: "Took",
      cell: (row) => tookText(row.requestedAt, row.finishedAt),
      width: 110,
    },
    {
      id: "failure",
      header: "Failure",
      cell: (row) => {
        const failure = failureText(row);
        return failure && <span className={styles.failure}>{failure}</span>;
      },
      wrap: true,
    },
  ];
}
