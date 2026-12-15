import type { ClientView } from "@/generated/ClientView";
import type { DirectoryHistoryEntry } from "@/generated/DirectoryHistoryEntry";
import type { DirectoryRecord } from "@/generated/DirectoryRecord";
import { CorrectionHistory, CorrectionHistoryTable } from "@/lib/CorrectionHistory";
import { useCommandQuery } from "@/lib/commands";
import { LIST_CLIENTS } from "../contract";
import { linkLabels } from "../practitioners/ordersFor";

/** The saved facts of one revision; `clients` names the clients a practitioner ordered for. */
const factsOf = (clients: readonly ClientView[]) => (row: DirectoryHistoryEntry) => {
  const value = row.snapshot;
  const label =
    value.kind === "practitioner"
      ? `${value.npi} · ${value.family_name}, ${value.given_names ?? ""} · ${value.phone ?? "No phone"}`
      : `${value.code} · ${value.name}`;
  const status = `${label} · ${value.active ? "Active" : "Retired"}`;
  if (value.kind !== "practitioner" || !value.orders_for) return status;
  const places = linkLabels(clients, value.orders_for).join(", ") || "none";
  return `${status} · Orders for ${places}`;
};

/** The correction history of one client, location or practitioner. */
export function DirectoryHistory({ record }: { record: DirectoryRecord }) {
  const facts = factsOf(useCommandQuery<ClientView[]>(LIST_CLIENTS).data ?? []);
  return (
    <CorrectionHistory<DirectoryHistoryEntry>
      command="directory_history"
      input={{ record }}
      label="Directory correction history"
      facts={facts}
    />
  );
}

/** The same history as a table alone, for a page that opens it from its own link. */
export function DirectoryHistoryTable({ record }: { record: DirectoryRecord }) {
  const facts = factsOf(useCommandQuery<ClientView[]>(LIST_CLIENTS).data ?? []);
  return (
    <CorrectionHistoryTable<DirectoryHistoryEntry>
      command="directory_history"
      input={{ record }}
      label="Directory correction history"
      facts={facts}
    />
  );
}
