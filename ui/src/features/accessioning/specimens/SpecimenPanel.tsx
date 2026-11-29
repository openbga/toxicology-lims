import { type ReactNode, useMemo, useState } from "react";
import { Link } from "react-router";
import { Alert } from "@/components/Alert";
import { Button } from "@/components/Button";
import { DataGrid, type GridRowActions } from "@/components/DataGrid";
import type { ActionItem } from "@/components/RowActions";
import { Section } from "@/components/Section";
import { StatusBadge } from "@/components/StatusBadge";
import { Timestamp } from "@/components/Timestamp";
import type { AccessionSpecimenView } from "@/generated/AccessionSpecimenView";
import type { ContainerView } from "@/generated/ContainerView";
import { labelOf } from "@/lib/choices";
import { useHasCapability } from "@/lib/commands";
import { usePersonText } from "@/lib/person";
import styles from "../accessioning.module.css";
import { AliquotDialog } from "./AliquotDialog";
import { containerColumns } from "./containerColumns";
import { acceptanceStatus, discrepancyText, hasLabelJob, RECEIPT_DECISIONS } from "./labels";
import { PrintLabelsDialog } from "./PrintLabelsDialog";
import { ReceiptChronologyDialog } from "./ReceiptChronologyDialog";
import { ReceiptDecisionDialog } from "./ReceiptDecisionDialog";
import { ReceiptStep } from "./ReceiptStep";
import receiving from "./receiving.module.css";

type OpenDialog =
  | { kind: "receipt" | "chronology" }
  | { kind: "print" | "reprint"; containers: readonly ContainerView[] }
  | { kind: "aliquot"; parent: ContainerView }
  | null;

interface SpecimenPanelProps {
  specimen: AccessionSpecimenView;
  /** "Specimen 1 (urine)": how the screen names this specimen. */
  title: string;
  accessionNumber: string;
  /** The accession's receipt progress, on the card when it is the accession's only specimen. */
  progress?: ReactNode;
}

const getRowId = (container: ContainerView) => container.containerId;
const canPrint = (container: ContainerView) => container.allowedActions.includes("print_labels");
const canAliquot = (container: ContainerView) =>
  container.allowedActions.includes("create_aliquot");

/**
 * One specimen: its receipt step, its receipt decisions and its containers, with their label
 * jobs. Actions come from the engine's `allowedActions`, per specimen and per container;
 * labels for several containers print together from the selection.
 */
export function SpecimenPanel({ specimen, title, accessionNumber, progress }: SpecimenPanelProps) {
  const accession = useHasCapability("accession");
  const quality = useHasCapability("manage_quality");
  const unresolved = specimen.decisions.some((d) => d.causalSequence === null);
  const [selectedIds, setSelectedIds] = useState<ReadonlySet<string>>(new Set());
  const [dialog, setDialog] = useState<OpenDialog>(null);
  const columns = useMemo(() => {
    const labels = new Map(specimen.containers.map((each) => [each.containerId, each.labelCode]));
    return containerColumns(accessionNumber, (id) => labels.get(id) ?? "an unknown container");
  }, [accessionNumber, specimen.containers]);
  const selected = specimen.containers.filter((each) => selectedIds.has(each.containerId));
  const printable = accession ? specimen.containers.filter(canPrint) : [];
  const status = cardStatus(specimen.acceptance);
  const close = () => setDialog(null);
  const rowActions: GridRowActions<ContainerView> = {
    label: (container) => container.labelCode,
    hasItems: (container) => accession && (canPrint(container) || canAliquot(container)),
    items: (container) => (accession ? containerActions(container, setDialog) : []),
  };

  const labelAction = selectedIds.size === 0 ? bannerLabelAction(printable, setDialog) : undefined;

  return (
    <div className={receiving.specimenCard} data-state={status.state}>
      <Section title={title} actions={<StatusBadge tone={status.tone}>{status.label}</StatusBadge>}>
        {progress}
        {unresolved && (
          <Alert tone="warning" title="Receipt chronology unresolved">
            Testing and release remain blocked until reliable evidence establishes the decision
            order.{" "}
            {quality && (
              <Button onPress={() => setDialog({ kind: "chronology" })}>
                Review receipt chronology
              </Button>
            )}
          </Alert>
        )}
        <ReceiptStep
          specimen={specimen}
          onDecide={() => setDialog({ kind: "receipt" })}
          labelAction={labelAction}
        />
        <DataGrid
          label={`Containers of ${title}`}
          columns={columns}
          rows={specimen.containers}
          getRowId={getRowId}
          {...(accession
            ? {
                rowActions,
                bulk: {
                  selectedIds,
                  onChange: setSelectedIds,
                  actions: selected.length > 0 && selected.every(canPrint) && (
                    <BulkLabelActions selected={selected} open={setDialog} />
                  ),
                },
              }
            : {})}
        />
        <ul aria-label="Container material records">
          {specimen.containers.map((container) => (
            <li key={container.containerId}>
              <Link to={`/containers?labelCode=${encodeURIComponent(container.labelCode)}`}>
                Material history and actions: {container.labelCode}
              </Link>
            </li>
          ))}
        </ul>
        {specimen.decisions.length > 1 && <ReceiptDecisions specimen={specimen} title={title} />}
        {dialog?.kind === "chronology" && (
          <ReceiptChronologyDialog specimen={specimen} onClose={close} />
        )}
        {dialog?.kind === "receipt" && (
          <ReceiptDecisionDialog specimen={specimen} title={title} onClose={close} />
        )}
        {(dialog?.kind === "print" || dialog?.kind === "reprint") && (
          <PrintLabelsDialog containers={dialog.containers} kind={dialog.kind} onClose={close} />
        )}
        {dialog?.kind === "aliquot" && <AliquotDialog parent={dialog.parent} onClose={close} />}
      </Section>
    </div>
  );
}

/**
 * The card's badge and border: waiting for a decision in the accent colour, accepted in
 * green; held and rejected keep the plain border.
 */
function cardStatus(acceptance: AccessionSpecimenView["acceptance"]) {
  if (acceptance === "received") {
    return { label: "Waiting for a receipt decision", tone: "warning" as const, state: "pending" };
  }
  const status = acceptanceStatus(acceptance);
  return { ...status, state: status.tone === "success" ? "accepted" : undefined };
}

/**
 * The banner's label button. A container with a label job can only be reprinted, so the
 * button prints the containers never labelled and offers the reprint once all have a job.
 */
function bannerLabelAction(
  printable: readonly ContainerView[],
  open: (dialog: OpenDialog) => void,
) {
  const neverLabelled = printable.filter((container) => !hasLabelJob(container));
  if (neverLabelled.length > 0) {
    return {
      label: "Print labels",
      onPress: () => open({ kind: "print", containers: neverLabelled }),
    };
  }
  if (printable.length === 0) return undefined;
  return {
    label: "Reprint labels",
    onPress: () => open({ kind: "reprint", containers: printable }),
  };
}

/**
 * The selection's label button, matching what the engine accepts: Print for containers never
 * labelled, Reprint (with a reason) for labelled ones. A mixed selection offers neither.
 */
function BulkLabelActions({
  selected,
  open,
}: {
  selected: readonly ContainerView[];
  open: (dialog: OpenDialog) => void;
}) {
  const labelled = selected.filter(hasLabelJob).length;
  if (labelled === 0) {
    return (
      <Button onPress={() => open({ kind: "print", containers: selected })}>Print labels</Button>
    );
  }
  if (labelled === selected.length) {
    return (
      <Button onPress={() => open({ kind: "reprint", containers: selected })}>
        Reprint labels
      </Button>
    );
  }
  return (
    <span>
      Some of these containers already have a label. Select only labelled or only never-labelled
      containers to print.
    </span>
  );
}

/** One container's actions, as its row menu offers them. */
function containerActions(
  container: ContainerView,
  open: (dialog: OpenDialog) => void,
): ActionItem[] {
  const items: ActionItem[] = [];
  if (canPrint(container)) {
    const reprint = hasLabelJob(container);
    items.push({
      id: reprint ? "reprint" : "print",
      label: reprint ? "Reprint label" : "Print label",
      onAction: () => open({ kind: reprint ? "reprint" : "print", containers: [container] }),
    });
  }
  if (canAliquot(container)) {
    items.push({
      id: "create_aliquot",
      label: "Create aliquot",
      onAction: () => open({ kind: "aliquot", parent: container }),
    });
  }
  return items;
}

/** The specimen's receipt decisions, oldest first, when there is more than one. */
function ReceiptDecisions({ specimen, title }: Pick<SpecimenPanelProps, "specimen" | "title">) {
  const person = usePersonText();
  return (
    <ul className={styles.list} aria-label={`Receipt decisions for ${title}`}>
      {specimen.decisions.map((decision) => (
        <li key={decision.decisionId}>
          {labelOf(RECEIPT_DECISIONS, decision.decision)} by{" "}
          {person(decision.decidedBy, decision.decidedByDisplay)},{" "}
          <Timestamp value={decision.decidedAt} />. {discrepancyText(decision.discrepancies)}.
          {decision.policyReference && ` Policy ${decision.policyReference}: ${decision.scope}.`}
          {decision.reason && ` Reason: ${decision.reason}`}
        </li>
      ))}
    </ul>
  );
}
