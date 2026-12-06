import { useState } from "react";
import { Controller, useFormContext, useFormState } from "react-hook-form";
import { Alert } from "@/components/Alert";
import { Checkbox } from "@/components/Checkbox";
import type { CommandError } from "@/generated/CommandError";
import styles from "@/styles/layout.module.css";

/** The input field on which the engine asks to confirm a drive not known to be encrypted. */
const FIELD = "confirmUnencrypted";

/** The dialog's extra field: unticked until the engine asks. */
export interface FolderConfirmation {
  confirmUnencrypted: boolean;
}

/**
 * Whether `error` only asks for that confirmation. It is a question about the folder just
 * chosen, not a refusal, so the dialog leaves its error box out for it.
 */
export const asksUnencrypted = (error: CommandError): boolean =>
  error.code === "validation" && error.fieldErrors.some((each) => each.field === FIELD);

/**
 * What the dialog says above its buttons about the folder: first that nothing is written
 * before it is chosen; then, if the engine finds the chosen drive not encrypted, its words and
 * a box to tick before it writes there (#5087). The question stays once asked, so the person
 * can tick the box and confirm again, or clear it to choose another folder.
 */
export function ExitFolderStep() {
  const { control } = useFormContext<FolderConfirmation>();
  const { errors } = useFormState({ control, name: FIELD });
  const [asked, setAsked] = useState<string | null>(null);
  // Keeps the question after the form clears the error on the next change.
  const message = errors[FIELD]?.message;
  if (message && message !== asked) setAsked(message);
  if (asked === null) {
    return (
      <p className={styles.hint}>Next you choose the folder; nothing is written before that.</p>
    );
  }
  return (
    <div className={styles.stack}>
      <Alert tone="warning" title="This drive is not known to be encrypted">
        <p>{asked}</p>
      </Alert>
      <Controller
        control={control}
        name={FIELD}
        render={({ field }) => (
          <Checkbox name={FIELD} isSelected={field.value} onChange={field.onChange} autoFocus>
            I will keep the package on this drive as I keep patient records
          </Checkbox>
        )}
      />
      <p className={styles.hint}>
        Tick the box to write to the folder you chose. Clear it to choose another folder.
      </p>
    </div>
  );
}
