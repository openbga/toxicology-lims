import { Alert } from "@/components/Alert";
import { ChoiceInput, TextInput } from "@/components/FormFields";
import { QueryContent } from "@/components/QueryContent";
import type { SpecimenTypeUsage } from "@/generated/SpecimenTypeUsage";
import type { SpecimenTypeView } from "@/generated/SpecimenTypeView";
import type { UpdateSpecimenType } from "@/generated/UpdateSpecimenType";
import { CommandDialog } from "@/lib/CommandDialog";
import { useCommandQuery } from "@/lib/commands";
import { DIRECTORY_STATES } from "../clients/CorrectClientDialog";
import { LIST_SPECIMEN_TYPES, SPECIMEN_TYPE_HISTORY, SPECIMEN_TYPE_USAGE } from "../contract";

interface Values {
  code: string;
  name: string;
  state: string | null;
  reason: string;
}

/** What a correction of this specimen type affects, most specific first. */
function notes(type: SpecimenTypeView, usage: SpecimenTypeUsage): string[] {
  const using = [...usage.methods, ...usage.tests]
    .map((use) => `${use.code} version ${use.version} (${use.status})`)
    .join(", ");
  return [
    usage.codeInUse
      ? `Code ${type.code} is permanent because records use it. To fix a wrong code, retire the specimen type and add a new one.`
      : "The code can change only while nothing uses the specimen type.",
    using
      ? `Used by ${using}. To retire it, first remove it from these methods, tests and panels in a new version.`
      : "Retiring hides it from new methods; existing records keep it.",
    "Methods and tests show the corrected values. Results, reports and catalog previews already issued keep what they showed.",
  ];
}

/**
 * Corrects or retires the specimen type as a new revision with a reason (REQ-ANA-002). The
 * engine says whether the code is still changeable and which current or draft methods, tests
 * and panels use the type; it refuses retirement while any does.
 */
export function CorrectSpecimenTypeDialog({
  specimenType,
  onClose,
}: {
  specimenType: SpecimenTypeView;
  onClose: () => void;
}) {
  const usage = useCommandQuery<SpecimenTypeUsage>(SPECIMEN_TYPE_USAGE, {
    input: { specimenTypeId: specimenType.id },
  });
  return (
    <QueryContent query={usage} what="specimen type usage">
      {(used) => (
        <CommandDialog<Values, UpdateSpecimenType, SpecimenTypeView>
          title="Correct specimen type"
          submitLabel="Save correction"
          command={{
            name: "update_specimen_type",
            invalidates: [LIST_SPECIMEN_TYPES, SPECIMEN_TYPE_HISTORY, SPECIMEN_TYPE_USAGE],
          }}
          defaultValues={{
            code: specimenType.code,
            name: specimenType.name,
            state: specimenType.active ? "active" : "retired",
            reason: "",
          }}
          toInput={(values) => ({
            specimenTypeId: specimenType.id,
            expectedRevision: specimenType.revision,
            code: used.codeInUse ? specimenType.code : values.code.trim(),
            name: values.name.trim(),
            active: values.state === "active",
            reason: values.reason.trim(),
          })}
          fieldPaths={{ active: "state" }}
          successTitle="Specimen type correction saved"
          onClose={onClose}
        >
          <Alert tone="info" compact>
            <ul>
              {notes(specimenType, used).map((note) => (
                <li key={note}>{note}</li>
              ))}
            </ul>
          </Alert>
          <TextInput
            name="code"
            label="Code"
            isRequired
            isDisabled={used.codeInUse}
            description={used.codeInUse ? undefined : "Letters, digits, '.', '_' or '-'."}
          />
          <TextInput name="name" label="Name" isRequired />
          <ChoiceInput
            name="state"
            label="Availability for new use"
            isRequired
            options={DIRECTORY_STATES}
          />
          <TextInput
            name="reason"
            label="Reason"
            isRequired
            description="Why the specimen type is corrected or retired, up to 1000 characters."
          />
        </CommandDialog>
      )}
    </QueryContent>
  );
}
