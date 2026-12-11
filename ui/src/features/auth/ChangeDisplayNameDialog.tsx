import { Controller, useFormContext } from "react-hook-form";
import { ReasonField } from "@/components/ReasonField";
import { TextField } from "@/components/TextField";
import type { ChangeDisplayNameInput } from "@/generated/ChangeDisplayNameInput";
import { CommandDialog } from "@/lib/CommandDialog";
import { CURRENT_SESSION } from "@/lib/commands";
import { textFieldProps } from "@/lib/form";

interface ChangeDisplayNameDialogProps {
  userId: string;
  /** The name now, which the new one must differ from. */
  displayName: string;
  /** The revision the person saw when they chose another account; `null` for one's own name. */
  expectedRevision: number | null;
  onClose: () => void;
}

interface Values {
  displayName: string;
  reason: string;
}

/**
 * Changes a person's display name, with a reason for the audit trail (#5128). An administrator
 * changes another account's from Users; everyone changes their own from the user menu. The
 * username and the sign-in stay as they are. The session and the user list are read again so
 * the new name shows at once.
 */
export function ChangeDisplayNameDialog({
  userId,
  displayName,
  expectedRevision,
  onClose,
}: ChangeDisplayNameDialogProps) {
  return (
    <CommandDialog<Values, ChangeDisplayNameInput>
      title="Change display name"
      submitLabel="Change display name"
      command={{ name: "change_display_name", invalidates: [CURRENT_SESSION, "list_users"] }}
      defaultValues={{ displayName, reason: "" }}
      toInput={(values) => ({
        userId,
        expectedRevision,
        displayName: values.displayName.trim(),
        reason: values.reason.trim(),
      })}
      canSubmit={(values) => values.displayName.trim() !== displayName}
      successTitle={(values) => `Display name changed to ${values.displayName.trim()}`}
      onClose={onClose}
    >
      <p>
        The display name is shown in the app and in the audit trail. The username and the sign-in do
        not change.
      </p>
      <DisplayNameField />
      <ReasonField example="Name changed after marriage" />
    </CommandDialog>
  );
}

function DisplayNameField() {
  const { control } = useFormContext<Values>();
  return (
    <Controller
      control={control}
      name="displayName"
      rules={{ validate: (value) => value.trim() !== "" || "Enter the person's name." }}
      render={(controller) => (
        <TextField
          {...textFieldProps(controller)}
          label="Display name"
          description="Up to 100 characters."
          autoComplete="off"
          isRequired
          autoFocus
        />
      )}
    />
  );
}
