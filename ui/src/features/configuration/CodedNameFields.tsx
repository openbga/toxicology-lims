import { TextInput } from "@/components/FormFields";
import type { CatalogCodedName } from "@/generated/CatalogCodedName";

/**
 * The laboratory's code and display name of a new record. `autoFocus` is off where the fields
 * move after the form opened, so moving them does not take the focus.
 */
export function CodedNameFields({
  autoFocus = true,
  codeDescription = "Letters, digits, dot, underscore or hyphen. It can't be changed later.",
  nameDescription,
  validateCode,
}: {
  autoFocus?: boolean;
  codeDescription?: string;
  /** A check of the code's characters before Save; the engine checks it again. */
  validateCode?: (value: string) => true | string;
  /** What the name is, with an example; without it the field has no hint. */
  nameDescription?: string;
}) {
  return (
    <>
      <TextInput
        name="code"
        label="Code"
        description={codeDescription}
        isRequired
        validate={validateCode}
        checkOnBlur={validateCode !== undefined}
        autoFocus={autoFocus}
      />
      <TextInput name="name" label="Name" description={nameDescription} isRequired />
    </>
  );
}

/** The code and name as typed, without surrounding spaces; the engine validates them. */
export function trimCodedName({ code, name }: CatalogCodedName): CatalogCodedName {
  return { code: code.trim(), name: name.trim() };
}
