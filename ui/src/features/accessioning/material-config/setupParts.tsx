import { History, Pencil, SquareArrowOutUpRight } from "lucide-react";
import { useNavigate } from "react-router";
import type { GridRowActions } from "@/components/DataGrid";
import type { ActionItem } from "@/components/RowActions";
import { StatusBadge } from "@/components/StatusBadge";
import { useHasCapability } from "@/lib/commands";

/** Printers and storage locations share one page; this is its one name. */
export const PAGE_TITLE = "Printers and storage";
export const EXCURSIONS_PATH = "/specimens/storage";

/** The Audit trail filtered on one record of `recordType` (`printer`, `location`). */
export const auditPath = (recordType: string, recordId: string) =>
  `/audit?${new URLSearchParams({ recordType, recordId })}`;

/** "Active", or "Retired" with the same word as the rest of the catalog. */
export const availabilityText = (row: { active: boolean }) => (row.active ? "Active" : "Retired");

export function AvailabilityBadge({ active }: { active: boolean }) {
  return (
    <StatusBadge tone={active ? "success" : "neutral"}>{availabilityText({ active })}</StatusBadge>
  );
}

/** The tabs of the page, each its own list with its own Find. */
export function setupTabs(selectedId: "printers" | "locations") {
  return {
    label: "Printers and storage sections",
    selectedId,
    tabs: [
      { id: "printers", label: "Label printers", href: "/setup/material?tab=printers" },
      { id: "locations", label: "Storage locations", href: "/setup/material?tab=locations" },
    ],
  };
}

interface RowActionOptions<Row> {
  label: (row: Row) => string;
  open: (row: Row) => void;
  /** "Configure printer": for `manage_configuration` only. */
  configure: { label: string; run: (row: Row) => void };
  recordType: string;
  recordId: (row: Row) => string;
  /** More items after Open, such as the containers stored here and a link to the excursions. */
  more?: (row: Row) => ActionItem[];
}

/**
 * The row menu: Open, the page's own links, Configure for editors, then View in audit trail
 * for people with `view_audit`. Every person who can open the page can open a row.
 */
export function useSetupRowActions<Row>(options: RowActionOptions<Row>): GridRowActions<Row> {
  const navigate = useNavigate();
  const canEdit = useHasCapability("manage_configuration");
  const canAudit = useHasCapability("view_audit");
  return {
    label: options.label,
    hasItems: () => true,
    items: (row) => [
      { id: "open", label: "Open", icon: SquareArrowOutUpRight, onAction: () => options.open(row) },
      ...(options.more?.(row) ?? []),
      ...(canEdit
        ? [
            {
              id: "configure",
              label: options.configure.label,
              icon: Pencil,
              onAction: () => options.configure.run(row),
            },
          ]
        : []),
      ...(canAudit
        ? [
            {
              id: "audit",
              label: "View in audit trail",
              icon: History,
              isSeparated: true,
              onAction: () => navigate(auditPath(options.recordType, options.recordId(row))),
            },
          ]
        : []),
    ],
  };
}
