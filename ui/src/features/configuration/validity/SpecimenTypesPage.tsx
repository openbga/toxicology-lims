import { useState } from "react";
import { useNavigate } from "react-router";
import type { GridRowActions } from "@/components/DataGrid";
import type { SpecimenTypeView } from "@/generated/SpecimenTypeView";
import { useCommandQuery, useHasCapability } from "@/lib/commands";
import { useOpenRecordPage } from "@/lib/recordSequence";
import { AddCodedDialog } from "../AddCodedDialog";
import { SPECIMEN_TYPE_COLUMNS, specimenTypePath } from "../catalogColumns";
import { LIST_SPECIMEN_TYPES, MANAGE_CONFIGURATION } from "../contract";
import { byId, Directory } from "../Directory";
import { DRAFT_PARAM, NEW_DRAFT } from "../VersionedRecordPage";
import { CorrectSpecimenTypeDialog } from "./CorrectSpecimenTypeDialog";
import { usePolicyFilter } from "./policyState";

const TITLE = "Specimen types";
const FIND_FIELDS = (row: SpecimenTypeView) => [row.code, row.name];

/**
 * The specimen types the laboratory accepts (REQ-SPC-008), each with its validity policy's
 * version in effect and any draft awaiting approval, from the engine. A row opens the
 * specimen type's page with its validity policy versions; its "⋯" menu opens the page,
 * starts a new draft version or opens the draft awaiting approval (`manage_configuration`),
 * and opens its audit trail (`view_audit`). Worst case about 50.
 */
export function SpecimenTypesPage() {
  const specimenTypes = useCommandQuery<SpecimenTypeView[]>(LIST_SPECIMEN_TYPES);
  const openPage = useOpenRecordPage(specimenTypePath, TITLE);
  const openNewDraft = useOpenRecordPage(
    (id) => `${specimenTypePath(id)}?${DRAFT_PARAM}=${NEW_DRAFT}`,
    TITLE,
  );
  const navigate = useNavigate();
  const canManage = useHasCapability(MANAGE_CONFIGURATION);
  const canAudit = useHasCapability("view_audit");
  const filters = usePolicyFilter(specimenTypes.data);
  const [correcting, setCorrecting] = useState<SpecimenTypeView | null>(null);
  const rowActions: GridRowActions<SpecimenTypeView> = {
    label: (row) => row.code,
    hasItems: () => true,
    items: (row) => [
      { id: "open", label: "Open", onAction: () => openPage(row.id, []) },
      ...(canManage
        ? [
            row.draftVersion === null
              ? {
                  id: "draft",
                  label: "New draft version",
                  onAction: () => openNewDraft(row.id, []),
                }
              : {
                  id: "draft",
                  label: `Open draft version ${row.draftVersion}`,
                  onAction: () => openPage(row.id, []),
                },
          ]
        : []),
      ...(canManage
        ? [
            {
              id: "correct",
              label: "Correct specimen type",
              onAction: () => setCorrecting(row),
            },
          ]
        : []),
      ...(canAudit
        ? [
            {
              id: "audit",
              label: "View in audit trail",
              onAction: () =>
                navigate(
                  `/audit?${new URLSearchParams({ recordType: "specimen_type", recordId: row.id })}`,
                ),
            },
          ]
        : []),
    ],
  };
  return (
    <>
      <Directory
        title={TITLE}
        noun={{ many: "specimen types", one: "specimen type" }}
        query={specimenTypes}
        columns={SPECIMEN_TYPE_COLUMNS}
        filters={filters}
        getRowId={byId}
        findFields={FIND_FIELDS}
        findPlaceholder="Code or name"
        onRowAction={(row, order) => openPage(row.id, order)}
        rowActions={rowActions}
        add={{
          label: "Add specimen type",
          emptyText: "Add the specimen types the laboratory accepts.",
          dialog: (onClose) => (
            <AddCodedDialog
              noun="Specimen type"
              command="create_specimen_type"
              invalidates={[LIST_SPECIMEN_TYPES]}
              onSaved={(id) => openPage(id, [])}
              onClose={onClose}
            />
          ),
        }}
      />
      {correcting && (
        <CorrectSpecimenTypeDialog specimenType={correcting} onClose={() => setCorrecting(null)} />
      )}
    </>
  );
}
