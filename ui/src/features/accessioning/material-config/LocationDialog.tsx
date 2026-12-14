import { useFormContext } from "react-hook-form";
import { ChoiceInput, RecordPickerInput, TextInput } from "@/components/FormFields";
import type { ConfigureStorageLocationInput } from "@/generated/ConfigureStorageLocationInput";
import type { LocationType } from "@/generated/LocationType";
import type { StorageLocationView } from "@/generated/StorageLocationView";
import { CommandDialog } from "@/lib/CommandDialog";
import { choiceOf, omittedIfBlank } from "@/lib/choices";
import { validateCode } from "@/lib/form";
import { LOCATION_TYPES, withDescendants } from "./locationTree";

interface Values {
  parentId: string | null;
  code: string;
  name: string;
  locationType: LocationType | null;
  rangeSource: "own" | "parent" | null;
  lowestCelsius: string;
  highestCelsius: string;
  capacity: string;
  storageCondition: string;
  active: string;
}

const DEGREES = {
  pattern: /^-?\d+(\.\d+)?$/,
  message: "Enter a number, such as 2 or -20.5.",
  description: "Optional; both limits or neither.",
};

export function LocationDialog({
  location,
  locations,
  onClose,
}: {
  location?: StorageLocationView;
  locations: readonly StorageLocationView[];
  onClose: () => void;
}) {
  return (
    <CommandDialog<Values, ConfigureStorageLocationInput>
      title={location ? `Configure location ${location.code}` : "Add storage location"}
      submitLabel="Save location"
      command={{
        name: "configure_location",
        invalidates: ["list_locations", "get_accession", "find_container"],
      }}
      defaultValues={{
        parentId: location?.parentId ?? null,
        code: location?.code ?? "",
        name: location?.name ?? "",
        locationType: location?.locationType ?? null,
        rangeSource: location?.usesParentRange ? "parent" : "own",
        lowestCelsius: location?.lowestCelsius ?? "",
        highestCelsius: location?.highestCelsius ?? "",
        capacity: location?.capacity ? String(location.capacity) : "",
        storageCondition: location?.storageCondition ?? "",
        active: location?.active === false ? "no" : "yes",
      }}
      toInput={(v) => {
        const useParent = v.parentId !== null && v.rangeSource === "parent";
        return {
          locationId: location?.locationId,
          expectedRevision: location?.revision,
          code: v.code.trim(),
          name: v.name.trim(),
          parentId: v.parentId ?? undefined,
          locationType: choiceOf(LOCATION_TYPES, v.locationType) ?? undefined,
          usesParentRange: useParent,
          lowestCelsius: useParent ? undefined : omittedIfBlank(v.lowestCelsius),
          highestCelsius: useParent ? undefined : omittedIfBlank(v.highestCelsius),
          capacity: v.capacity.trim() ? Number(v.capacity) : undefined,
          storageCondition: omittedIfBlank(v.storageCondition),
          active: v.active === "yes",
        };
      }}
      isFieldErrorUserFixable
      successTitle="Storage location saved"
      onClose={onClose}
    >
      <LocationFields location={location} locations={locations} />
      <ChoiceInput
        name="active"
        label="Available for moves"
        options={[
          { id: "yes", label: "Active" },
          { id: "no", label: "Retired" },
        ]}
        isRequired
      />
      <p>
        Retired locations remain in material history and are not offered for moves or excursions.
        Changing this record does not move containers or assess an excursion.
      </p>
    </CommandDialog>
  );
}

/** Where the location is, what it is, its allowed range and its capacity. */
function LocationFields({
  location,
  locations,
}: {
  location?: StorageLocationView;
  locations: readonly StorageLocationView[];
}) {
  const { watch, getValues, setValue } = useFormContext<Values>();
  const blocked = location ? withDescendants(locations, location.locationId) : new Set<string>();
  const options = locations
    .filter((row) => !blocked.has(row.locationId))
    .map((row) => ({ id: row.locationId, label: `${row.code} — ${row.name}` }));
  const parent = locations.find((row) => row.locationId === watch("parentId"));
  const parentHasRange = parent?.effectiveLowestCelsius != null;
  const usesParent = parentHasRange && watch("rangeSource") === "parent";
  const suggestCode = (parentId: string | null) => {
    const chosen = locations.find((row) => row.locationId === parentId);
    if (chosen && getValues("code").trim() === "") setValue("code", `${chosen.code}.`);
    if (!chosen) setValue("rangeSource", "own");
  };
  return (
    <>
      <RecordPickerInput
        name="parentId"
        label="Inside"
        options={options}
        placeholder="Top level"
        description="Optional: the room, refrigerator or shelf this location is in. A code that starts with its code is suggested."
        onChange={suggestCode}
      />
      <TextInput
        name="code"
        label="Code"
        isRequired
        validate={validateCode}
        checkOnBlur
        description="Unique; 1–64 lowercase letters, digits, dots, dashes or underscores."
      />
      <TextInput
        name="name"
        label="Name"
        isRequired
        description="Operator-facing location; up to 200 characters."
      />
      <ChoiceInput
        name="locationType"
        label="Type"
        options={LOCATION_TYPES}
        description="Optional."
      />
      {parentHasRange && (
        <ChoiceInput
          name="rangeSource"
          label="Allowed range"
          options={[
            { id: "own", label: "Enter limits for this location" },
            { id: "parent", label: `Use the range of ${parent.code}` },
          ]}
        />
      )}
      <TextInput
        name="lowestCelsius"
        label="Lowest allowed (°C)"
        format={DEGREES}
        isDisabled={usesParent}
      />
      <TextInput
        name="highestCelsius"
        label="Highest allowed (°C)"
        format={DEGREES}
        isDisabled={usesParent}
      />
      <TextInput
        name="capacity"
        label="Capacity (positions)"
        format={{
          pattern: /^\d{1,6}$/,
          message: "Enter a whole number of positions.",
          description: "Optional; 1–100,000 containers.",
        }}
      />
      <TextInput
        name="storageCondition"
        label="Storage condition"
        description="Optional laboratory-defined text, up to 1,000 characters. It is not checked against the allowed range."
      />
    </>
  );
}
