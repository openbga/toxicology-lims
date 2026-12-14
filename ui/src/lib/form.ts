import type {
  ControllerFieldState,
  ControllerRenderProps,
  FieldValues,
  Path,
} from "react-hook-form";

/** Maps a react-hook-form controller onto a text field's props. */
export function textFieldProps<Values extends FieldValues, Name extends Path<Values>>({
  field,
  fieldState,
}: {
  field: ControllerRenderProps<Values, Name>;
  fieldState: ControllerFieldState;
}) {
  return {
    name: field.name,
    value: field.value,
    onChange: field.onChange,
    onBlur: field.onBlur,
    inputRef: field.ref,
    errorMessage: fieldState.error?.message,
  };
}

const CODE_MAX = 64;

/**
 * Says what is wrong with a lab-defined code (lowercase letters, digits, dots, dashes or
 * underscores, up to 64), before Save. The engine checks the code again and stays the authority.
 */
export function validateCode(value: string): true | string {
  // The form saves the trimmed code, so surrounding spaces are not an error.
  const code = value.trim();
  for (const char of code) {
    if (/[a-z0-9._-]/.test(char)) continue;
    if (/[A-Z]/.test(char)) return `Use lowercase letters only: ${char} is uppercase.`;
    if (/\s/.test(char)) return "Spaces are not allowed; use a dash or underscore.";
    return `Character ${char} is not allowed.`;
  }
  const length = [...code].length;
  return length > CODE_MAX ? `Use at most ${CODE_MAX} characters (now ${length}).` : true;
}

/**
 * Says which characters of a client or location code are not allowed (letters, digits, dot,
 * underscore or hyphen), before Save. The engine checks the code again and stays the authority.
 */
export function validateDirectoryCode(value: string): true | string {
  const length = [...value.trim()].length;
  if (length > CODE_MAX) return `Use at most ${CODE_MAX} characters (now ${length}).`;
  const wrong = [...new Set([...value.trim()].filter((char) => !/[A-Za-z0-9._-]/.test(char)))];
  if (wrong.length === 0) return true;
  const named = wrong.map((char) => (char === " " ? "a space" : `'${char}'`));
  const list = named.length > 1 ? `${named.slice(0, -1).join(", ")} and ${named.at(-1)}` : named[0];
  return `Use letters, digits, dot, underscore or hyphen: ${list} ${wrong.length > 1 ? "are" : "is"} not allowed.`;
}
