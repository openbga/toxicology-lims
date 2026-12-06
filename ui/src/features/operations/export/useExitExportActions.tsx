import { Copy, ExternalLink, FolderOpen, History } from "lucide-react";
import { useNavigate } from "react-router";
import type { ActionItem } from "@/components/RowActions";
import { useToast } from "@/components/Toast";
import type { ExitExportRefInput } from "@/generated/ExitExportRefInput";
import type { ExitExportView } from "@/generated/ExitExportView";
import { useCommandMutation, useHasCapability } from "@/lib/commands";
import { OPEN_EXIT_EXPORT_FOLDER } from "../contract";

/** The audit trail of one export: the request and the completion are its events. */
export const auditPath = (row: ExitExportView) =>
  `/audit?${new URLSearchParams({ recordType: "exit_export", recordId: row.exportId })}`;

/**
 * What can be done with an export, once, for its row menu and its side panel. Opening the
 * folder asks the engine, which knows the path it stored; the page never passes a path. An
 * action that has nothing to act on (no stored path, no manifest) is absent, not disabled.
 */
export function useExitExportActions() {
  const toast = useToast();
  const navigate = useNavigate();
  const canAudit = useHasCapability("view_audit");
  const open = useCommandMutation<null, { input: ExitExportRefInput }>(OPEN_EXIT_EXPORT_FOLDER, {
    invalidates: [],
  });
  const openFolder = (row: ExitExportView) =>
    open.mutate(
      { input: { exportId: row.exportId } },
      {
        onError: (error) =>
          toast.show({ tone: "danger", title: "Folder not opened", description: error.message }),
      },
    );
  const copyHash = (row: ExitExportView) =>
    void navigator.clipboard.writeText(row.manifestSha256 ?? "").then(
      () => toast.show({ tone: "success", title: "SHA-256 copied" }),
      () => toast.show({ tone: "danger", title: "SHA-256 not copied" }),
    );
  return {
    canAudit,
    openFolder,
    copyHash,
    /** The row menu: open the panel, the folder, the checksum, the audit trail. */
    menu: (row: ExitExportView, openPanel: () => void): ActionItem[] => [
      { id: "open", label: "Open", icon: ExternalLink, onAction: openPanel },
      ...(row.folderPath === null
        ? []
        : [
            {
              id: "folder",
              label: "Open folder",
              icon: FolderOpen,
              onAction: () => openFolder(row),
            },
          ]),
      ...(row.manifestSha256 === null
        ? []
        : [{ id: "copy", label: "Copy SHA-256", icon: Copy, onAction: () => copyHash(row) }]),
      ...(canAudit
        ? [
            {
              id: "audit",
              label: "View in audit trail",
              icon: History,
              isSeparated: true,
              onAction: () => navigate(auditPath(row)),
            },
          ]
        : []),
    ],
  };
}
