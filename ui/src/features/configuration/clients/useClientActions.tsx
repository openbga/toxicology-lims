import { ExternalLink, History, MapPin, Send, SquarePen } from "lucide-react";
import { type ReactNode, useState } from "react";
import { useNavigate } from "react-router";
import type { GridRowActions } from "@/components/DataGrid";
import type { ActionItem } from "@/components/RowActions";
import type { ClientView } from "@/generated/ClientView";
import { useHasCapability } from "@/lib/commands";
import { auditPath } from "../../accessioning/material-config/setupParts";
import { AddDestinationDialog } from "../destinations/AddDestinationDialog";
import { AddLocationDialog } from "./AddLocationDialog";
import { CorrectClientDialog } from "./CorrectClientDialog";

type Kind = "correct" | "location" | "destination";

/**
 * The actions on a client from the list: its row menu (Open, then for people with
 * `manage_configuration` Correct client, Add location and Add destination, then View in audit
 * trail for `view_audit`), the panel's Correct client, and the one dialog they open. The
 * dialog looks the client up in the latest list, so a correction sends the current revision.
 */
export function useClientActions(
  clients: readonly ClientView[],
  /** Opens the client in the list's side panel; a client's own page offers no Open. */
  open?: (clientId: string) => void,
) {
  const navigate = useNavigate();
  const canEdit = useHasCapability("manage_configuration");
  const canAudit = useHasCapability("view_audit");
  const [pending, setPending] = useState<{ kind: Kind; id: string } | null>(null);
  const close = () => setPending(null);
  const client = clients.find((each) => each.id === pending?.id);
  const start = (kind: Kind, target: ClientView) => setPending({ kind, id: target.id });
  const editItems = (row: ClientView): ActionItem[] => [
    {
      id: "correct",
      label: "Correct client",
      icon: SquarePen,
      onAction: () => start("correct", row),
    },
    { id: "location", label: "Add location", icon: MapPin, onAction: () => start("location", row) },
    {
      id: "destination",
      label: "Add destination",
      icon: Send,
      onAction: () => start("destination", row),
    },
  ];
  const rowActions: GridRowActions<ClientView> = {
    label: (row) => row.name,
    hasItems: () => true,
    items: (row) => [
      ...(open
        ? [{ id: "open", label: "Open", icon: ExternalLink, onAction: () => open(row.id) }]
        : []),
      ...(canEdit ? editItems(row) : []),
      ...(canAudit
        ? [
            {
              id: "audit",
              label: "View in audit trail",
              icon: History,
              isSeparated: true,
              onAction: () => navigate(auditPath("client", row.id)),
            },
          ]
        : []),
    ],
  };
  const dialog: ReactNode = pending && client && (
    <ClientDialog kind={pending.kind} client={client} clients={clients} onClose={close} />
  );
  return { rowActions, correct: (row: ClientView) => start("correct", row), dialog };
}

function ClientDialog({
  kind,
  client,
  clients,
  onClose,
}: {
  kind: Kind;
  client: ClientView;
  clients: readonly ClientView[];
  onClose: () => void;
}) {
  if (kind === "location") return <AddLocationDialog client={client} onClose={onClose} />;
  if (kind === "destination") {
    return <AddDestinationDialog clients={clients} presetClientId={client.id} onClose={onClose} />;
  }
  return <CorrectClientDialog record={client} kind="client" onClose={onClose} />;
}
