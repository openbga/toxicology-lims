import { ChoiceInput, NPI_FORMAT, TextInput } from "@/components/FormFields";
import type { ClientView } from "@/generated/ClientView";
import type { PractitionerView } from "@/generated/PractitionerView";
import type { UpdatePractitioner } from "@/generated/UpdatePractitioner";
import { CommandDialog } from "@/lib/CommandDialog";
import { optionalText } from "@/lib/choices";
import { DIRECTORY_STATES } from "../clients/CorrectClientDialog";
import { LIST_PRACTITIONER_ACTIVITY, LIST_PRACTITIONERS } from "../contract";
import { OrdersForField } from "./OrdersForField";
import { linkChoice, linksFor } from "./ordersFor";
import { formatPhoneAsTyped, PRACTITIONER_PHONE_HELP, validatePractitionerPhone } from "./phone";

interface Values {
  npi: string;
  familyName: string;
  givenNames: string;
  phone: string;
  ordersFor: string[];
  state: string | null;
  reason: string;
}
export function CorrectPractitionerDialog({
  practitioner,
  clients,
  onClose,
}: {
  practitioner: PractitionerView;
  clients: readonly ClientView[];
  onClose: () => void;
}) {
  return (
    <CommandDialog<Values, UpdatePractitioner>
      title="Correct practitioner"
      submitLabel="Save correction"
      command={{
        name: "update_practitioner",
        invalidates: [LIST_PRACTITIONERS, LIST_PRACTITIONER_ACTIVITY, "directory_history"],
      }}
      defaultValues={{
        npi: practitioner.npi,
        familyName: practitioner.familyName,
        givenNames: practitioner.givenNames ?? "",
        phone: practitioner.phone ?? "",
        ordersFor: practitioner.ordersFor.map(linkChoice),
        state: practitioner.active ? "active" : "retired",
        reason: "",
      }}
      toInput={(values) => ({
        practitionerId: practitioner.id,
        expectedRevision: practitioner.revision,
        npi: values.npi.trim(),
        familyName: values.familyName.trim(),
        givenNames: optionalText(values.givenNames),
        phone: values.phone.trim(),
        ordersFor: linksFor(clients, values.ordersFor),
        active: values.state === "active",
        reason: values.reason.trim(),
      })}
      successTitle="Practitioner correction saved"
      onClose={onClose}
    >
      <p>
        Correct the same practitioner from supplied evidence. Do not transfer this identity to
        another person. Retiring removes the practitioner from new order selections; accepted orders
        and issued reports retain their records.
      </p>
      <TextInput
        name="npi"
        label="NPI"
        isRequired
        format={NPI_FORMAT}
        description={`${NPI_FORMAT.description} Must not belong to another registered practitioner.`}
      />
      <TextInput
        name="familyName"
        label="Family name"
        isRequired
        description="Supplied name, up to 200 characters."
      />
      <TextInput
        name="givenNames"
        label="Given names"
        description="Optional supplied names, up to 200 characters."
      />
      <TextInput
        name="phone"
        label="Phone"
        isRequired
        info={PRACTITIONER_PHONE_HELP}
        validate={validatePractitionerPhone}
        mask={formatPhoneAsTyped}
        placeholder="(555) 555-0100"
        description={
          practitioner.phone ? undefined : "Not recorded yet. Required with this correction."
        }
      />
      <OrdersForField clients={clients} />
      <ChoiceInput
        name="state"
        label="Availability for new orders"
        isRequired
        options={DIRECTORY_STATES}
      />
      <TextInput
        name="reason"
        label="Reason"
        isRequired
        description="Evidence-backed correction or retirement explanation, up to 1000 characters."
      />
    </CommandDialog>
  );
}
