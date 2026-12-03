import { useContext } from "react";
import { Link } from "react-router";
import { Button } from "@/components/Button";
import type { ClientView } from "@/generated/ClientView";
import type { DirectoryHistoryEntry } from "@/generated/DirectoryHistoryEntry";
import { useCommandQuery, useHasCapability } from "@/lib/commands";
import { formatShortReceived, LabTimeZoneContext } from "@/lib/format";
import { usePersonText } from "@/lib/person";
import { auditPath } from "../../accessioning/material-config/setupParts";

/** The line under a client's name: code, revision with when and by whom, history and audit. */
export function ClientHeaderLine({
  client,
  historyOpen,
  onToggleHistory,
}: {
  client: ClientView;
  historyOpen: boolean;
  onToggleHistory: () => void;
}) {
  const canAudit = useHasCapability("view_audit");
  const zone = useContext(LabTimeZoneContext);
  const person = usePersonText();
  const history = useCommandQuery<DirectoryHistoryEntry[]>("directory_history", {
    input: { record: { kind: "client", id: client.id } },
  });
  const latest = history.data?.find((entry) => entry.revision === client.revision);
  const verb = latest?.origin === "corrected" ? "corrected" : "registered";
  const when =
    latest && latest.origin !== "legacy_baseline" && latest.recordedBy
      ? `, ${verb} ${formatShortReceived(latest.recordedAt, zone, new Date())} by ${person(latest.recordedBy, latest.recordedByDisplay)}`
      : "";
  return (
    <>
      {`${client.code} · revision ${client.revision}${when} · `}
      <Button variant="link" onPress={onToggleHistory}>
        {historyOpen ? "Hide correction history" : "Show correction history"}
      </Button>
      {canAudit && (
        <>
          {" · "}
          <Link to={auditPath("client", client.id)}>View in audit trail</Link>
        </>
      )}
    </>
  );
}
