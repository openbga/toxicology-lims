import { Eye, EyeOff } from "lucide-react";
import { useState } from "react";
import { Button } from "react-aria-components";
import { Controller, useFormContext } from "react-hook-form";
import { TextField } from "@/components/TextField";
import { textFieldProps } from "@/lib/form";
import styles from "./PasswordField.module.css";

interface PasswordFieldProps {
  label?: string;
  /** The engine's input field, so its field errors show here. */
  engineField?: string;
  autoFocus?: boolean;
}

/**
 * The person's current password as `password`, inside a react-hook-form `FormProvider`, with an
 * eye at the end of the field that shows or hides what is typed.
 */
export function PasswordField({
  label = "Password",
  engineField = "password",
  autoFocus,
}: PasswordFieldProps) {
  const { control } = useFormContext<{ password: string }>();
  const [shown, setShown] = useState(false);
  const Icon = shown ? EyeOff : Eye;
  return (
    <Controller
      control={control}
      name="password"
      rules={{ required: "Enter your password." }}
      render={(controller) => (
        <TextField
          {...textFieldProps(controller)}
          name={engineField}
          label={label}
          type={shown ? "text" : "password"}
          autoComplete="current-password"
          isRequired
          autoFocus={autoFocus}
          adornment={
            <Button
              className={styles.eye}
              aria-label={shown ? "Hide password" : "Show password"}
              aria-pressed={shown}
              onPress={() => setShown(!shown)}
            >
              <Icon aria-hidden="true" />
            </Button>
          }
        />
      )}
    />
  );
}
