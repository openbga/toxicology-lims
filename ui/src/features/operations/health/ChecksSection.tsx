import { ExternalLink, History, ShieldCheck, SquareArrowRight } from "lucide-react";
import { useMemo, useState } from "react";
import { useNavigate } from "react-router";
import { DataGrid, type GridRowActions } from "@/components/DataGrid";
import { DetailLayout } from "@/components/DetailPanel";
import { EmptyState } from "@/components/EmptyState";
import type { ActionItem } from "@/components/RowActions";
import type { HealthCheckView } from "@/generated/HealthCheckView";
import type { HostHealthView } from "@/generated/HostHealthView";
import { allowedActionItems } from "@/lib/allowedActions";
import { useCan, useHasCapability } from "@/lib/commands";
import { useOpenRecord } from "@/lib/openRecord";
import { openRecordPanel } from "@/lib/openRecordPanel";
import { ATTEST_HEALTH_CHECK, HEALTH_QUERIES, MANAGE_CONFIGURATION } from "../contract";
import { CheckFilters } from "./CheckFilters";
import { CheckPanel } from "./CheckPanel";
import { CHECK_COLUMNS } from "./checkColumns";
import { checkFix } from "./checkFixes";
import { severityRank } from "./healthLabels";
import { NoteDialog } from "./NoteDialog";
import { checksIn, useStateFilter } from "./stateFilter";

const checkId = (check: HealthCheckView) => check.check;
const ACTIONS = [{ id: ATTEST_HEALTH_CHECK, label: "Attest" }];

/**
 * The checks with the overall state (REQ-OPS-008), most urgent first, so an alert is never
 * below the fold while the top bar reports it. A check opens in a side panel (`?open=` takes
 * its code). Checks the engine marks attestable, such as a UPS it cannot read, can be attested
 * by people with `manage_configuration`, from the panel or the row's menu. The State filter
 * (`?state=`) narrows the loaded checks; a check opened outside it stays open.
 */
export function ChecksSection({ health }: { health: HostHealthView }) {
  const canAttest = useHasCapability(MANAGE_CONFIGURATION);
  const record = useOpenRecord();
  const [attesting, setAttesting] = useState<HealthCheckView | null>(null);
  // Stable sort: checks of the same state keep the engine's order.
  const checks = useMemo(
    () => health.checks.toSorted((a, b) => severityRank(a.state) - severityRank(b.state)),
    [health.checks],
  );
  const [filter, setFilter] = useStateFilter();
  const shown = checksIn(checks, filter);
  // Engine request: `allowedActions` on `HealthCheckView` would replace this condition.
  const allowed = (check: HealthCheckView) =>
    canAttest && check.attestable ? [ATTEST_HEALTH_CHECK] : [];
  const actionsOf = (check: HealthCheckView) =>
    allowedActionItems(ACTIONS, allowed(check), () => setAttesting(check));
  const navigate = useNavigate();
  const can = useCan();
  // Every check has a menu: its panel, the screen of its next action, Attest where the engine
  // allows it, and the attestations in the audit trail (the record kind attestations are
  // audited under; the engine has no audit record per check).
  const rowActions: GridRowActions<HealthCheckView> = {
    label: (row) => row.label,
    hasItems: () => true,
    items: (row) => {
      const fix = checkFix(row.check);
      const items: ActionItem[] = [
        { id: "open", label: "Open", icon: ExternalLink, onAction: () => record.open(row.check) },
      ];
      if (fix && can(fix.capability)) {
        items.push({
          id: "fix",
          label: `Open ${fix.place}`,
          icon: SquareArrowRight,
          onAction: () => void navigate(fix.path),
        });
      }
      for (const item of allowedActionItems(ACTIONS, allowed(row), () => setAttesting(row))) {
        items.push({ ...item, icon: ShieldCheck });
      }
      if (row.attestable && can("view_audit")) {
        items.push({
          id: "audit",
          label: "View in audit trail",
          icon: History,
          isSeparated: true,
          onAction: () => void navigate("/audit?recordType=attestation"),
        });
      }
      return items;
    },
  };
  const panel = openRecordPanel(
    record,
    checks,
    checkId,
    (check) => (
      <CheckPanel
        check={check}
        actions={actionsOf(check)}
        onClose={record.close}
        onPrevious={record.previous}
        onNext={record.next}
      />
    ),
    <p>The app reports no such health check.</p>,
  );
  return (
    <>
      <DetailLayout panel={panel}>
        {checks.length > 0 && <CheckFilters checks={checks} filter={filter} onApply={setFilter} />}
        {checks.length === 0 ? (
          <EmptyState
            title="No checks reported"
            description="The app has not reported any check."
          />
        ) : shown.length === 0 ? (
          <EmptyState
            title="No checks in this state"
            description="Choose All to show every check."
          />
        ) : (
          <DataGrid
            label="Health checks"
            columns={CHECK_COLUMNS}
            rows={shown}
            getRowId={checkId}
            openRowId={record.openId}
            onOrderChange={record.followOrder}
            onRowAction={(row, order) => record.open(row.check, order)}
            rowActions={rowActions}
            fill
          />
        )}
      </DetailLayout>
      {attesting && (
        <NoteDialog
          title="Attest check"
          submitLabel="Attest"
          command={{ name: ATTEST_HEALTH_CHECK, invalidates: HEALTH_QUERIES }}
          toInput={(note) => ({ check: attesting.check, note })}
          successTitle="Attestation recorded"
          onClose={() => setAttesting(null)}
        >
          <p>
            {`${attesting.label}: you confirm that you checked this by hand. The app records who attested it and until when the attestation is valid.`}
          </p>
        </NoteDialog>
      )}
    </>
  );
}
