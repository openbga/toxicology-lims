import { useContext } from "react";
import { Link } from "react-router";
import { Alert } from "@/components/Alert";
import { Button } from "@/components/Button";
import { DetailPanel } from "@/components/DetailPanel";
import { Facts } from "@/components/Facts";
import { Section } from "@/components/Section";
import { StatusBadge } from "@/components/StatusBadge";
import type { ClientView } from "@/generated/ClientView";
import type { PractitionerActivityView } from "@/generated/PractitionerActivityView";
import type { PractitionerView } from "@/generated/PractitionerView";
import { useHasCapability } from "@/lib/commands";
import { LabTimeZoneContext } from "@/lib/format";
import { AvailabilityBadge, auditPath } from "../../accessioning/material-config/setupParts";
import { lastOrderText } from "../clients/ClientPanel";
import { DirectoryHistory } from "../clients/DirectoryHistory";
import { linkLabels } from "./ordersFor";
import { NO_PHONE, practitionerName } from "./practitionerColumns";
import styles from "./practitioners.module.css";

interface PractitionerPanelProps {
  practitioner: PractitionerView;
  clients: readonly ClientView[];
  activity: PractitionerActivityView | undefined;
  onCorrect: () => void;
  onClose: () => void;
  onPrevious: (() => void) | undefined;
  onNext: (() => void) | undefined;
}

/** The clients and locations the practitioner orders for, with Change for people who can correct. */
function OrdersFor({
  practitioner,
  clients,
  onChange,
}: {
  practitioner: PractitionerView;
  clients: readonly ClientView[];
  onChange: (() => void) | null;
}) {
  const labels = linkLabels(clients, practitioner.ordersFor);
  return (
    <Section
      variant="plain"
      title={`Orders for (${labels.length})`}
      actions={
        onChange && (
          <Button variant="quiet" onPress={onChange}>
            Change
          </Button>
        )
      }
    >
      {labels.length === 0 ? (
        <StatusBadge tone="warning">No client</StatusBadge>
      ) : (
        <ul className={styles.list}>
          {labels.map((label) => (
            <li key={label}>{label}</li>
          ))}
        </ul>
      )}
    </Section>
  );
}

/** One practitioner beside the list: who they order for, their phone and their activity. */
export function PractitionerPanel({
  practitioner,
  clients,
  activity,
  onCorrect,
  ...navigation
}: PractitionerPanelProps) {
  const canEdit = useHasCapability("manage_configuration");
  const canAudit = useHasCapability("view_audit");
  const zone = useContext(LabTimeZoneContext);
  const find = new URLSearchParams({ q: practitioner.familyName });
  return (
    <DetailPanel
      identifier={practitionerName(practitioner)}
      actions={canEdit && <Button onPress={onCorrect}>Correct practitioner</Button>}
      {...navigation}
    >
      {!practitioner.phone && (
        <div className={styles.phoneAlert}>
          <Alert tone="warning" title="Phone not recorded">
            The patient portal shows the practitioner's phone with each result. Add it with a
            correction. {canEdit && <Button onPress={onCorrect}>Add phone</Button>}
          </Alert>
        </div>
      )}
      <Facts
        items={[
          { label: "Family name", value: practitioner.familyName },
          { label: "Given names", value: practitioner.givenNames ?? "Not provided" },
          { label: "NPI", value: practitioner.npi },
          { label: "Phone", value: practitioner.phone ?? NO_PHONE },
          { label: "Availability", value: <AvailabilityBadge active={practitioner.active} /> },
          { label: "Revision", value: practitioner.revision },
        ]}
      />
      <OrdersFor
        practitioner={practitioner}
        clients={clients}
        onChange={canEdit ? onCorrect : null}
      />
      <Facts
        items={[
          {
            label: "Last order",
            value: activity?.lastOrderAt ? lastOrderText(activity, zone) : "—",
          },
          {
            label: "Orders in the last 30 days",
            value: (
              <>
                {activity?.ordersLast30Days ?? "—"}{" "}
                <Link to={`/orders?${find}`}>Open in Orders</Link>
              </>
            ),
          },
          ...(canAudit
            ? [
                {
                  label: "Audit",
                  value: (
                    <Link to={auditPath("practitioner", practitioner.id)}>View in audit trail</Link>
                  ),
                },
              ]
            : []),
        ]}
      />
      <DirectoryHistory
        key={practitioner.id}
        record={{ kind: "practitioner", id: practitioner.id }}
      />
    </DetailPanel>
  );
}
