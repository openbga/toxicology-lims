import { useState } from "react";
import { useFormContext, useWatch } from "react-hook-form";
import { Button } from "@/components/Button";
import { ChoiceInput, TextInput } from "@/components/FormFields";
import type { AccessionFormValues } from "./accessionValues";

/** The units toxicology specimens are measured in; anything else is typed as supplied. */
const UNITS = ["mL", "µL", "L", "g", "mg"].map((unit) => ({ id: unit, label: unit }));
const OTHER = "other";
const CHOICES = [...UNITS, { id: OTHER, label: "Other…" }];

/**
 * The unit of a specimen's volume: mL, µL, L, g or mg from the list, or Other… to type one as
 * supplied. A row starts at mL; a typed unit is kept as typed and can go back to the list.
 */
export function UnitInput({ index, isDisabled }: { index: number; isDisabled: boolean }) {
  const { control, setValue } = useFormContext<AccessionFormValues>();
  const name = `specimens.${index}.volumeUnit` as const;
  const unit = useWatch({ control, name });
  const [typing, setTyping] = useState(
    () => unit !== "" && !UNITS.some((item) => item.id === unit),
  );
  if (typing) {
    return (
      <div>
        <TextInput
          name={name}
          label="Unit"
          description="As supplied, such as mL."
          isDisabled={isDisabled}
        />
        <Button
          variant="link"
          isDisabled={isDisabled}
          onPress={() => {
            setValue(name, "mL", { shouldDirty: true });
            setTyping(false);
          }}
        >
          Choose from the list
        </Button>
      </div>
    );
  }
  return (
    <ChoiceInput
      name={name}
      label="Unit"
      options={CHOICES}
      isDisabled={isDisabled}
      onChange={(value) => {
        if (value !== OTHER) return;
        setValue(name, "", { shouldDirty: true });
        setTyping(true);
      }}
    />
  );
}
