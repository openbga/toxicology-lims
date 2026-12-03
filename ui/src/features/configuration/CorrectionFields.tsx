import { Alert } from "@/components/Alert";
import { TextInput } from "@/components/FormFields";

/** What the correction may and may not change, from how the record is used. */
export function CorrectionNotes({ notes }: { notes: readonly string[] }) {
  return (
    <Alert tone="info" compact>
      <ul>
        {notes.map((note) => (
          <li key={note}>{note}</li>
        ))}
      </ul>
    </Alert>
  );
}

/** Code and name of a corrected record; the code is locked once records use it. */
export function CodeAndNameFields({ codeInUse }: { codeInUse: boolean }) {
  return (
    <>
      <TextInput
        name="code"
        label="Code"
        isRequired
        isDisabled={codeInUse}
        description={codeInUse ? undefined : "Letters, digits, '.', '_' or '-'."}
      />
      <TextInput name="name" label="Name" isRequired />
    </>
  );
}
