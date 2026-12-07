import type { DataGridColumn } from "@/components/DataGrid";
import { Timestamp } from "@/components/Timestamp";

/** The identifying first column of the job lists: when the job was requested, sortable. */
export function requestedColumn<Row extends { requestedAt: string }>(): DataGridColumn<Row> {
  return {
    id: "requested",
    header: "Requested",
    identifier: true,
    cell: (row) => <Timestamp short value={row.requestedAt} />,
    zoned: true,
    sortValue: (row) => row.requestedAt,
    width: 190,
  };
}
