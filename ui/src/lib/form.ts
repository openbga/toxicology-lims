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
