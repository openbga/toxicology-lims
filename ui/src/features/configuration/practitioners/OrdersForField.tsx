import { useMemo } from "react";
import { Controller, useFormContext } from "react-hook-form";
import { RecordPicker } from "@/components/RecordPicker";
import type { ClientView } from "@/generated/ClientView";
import { linkLabel, ordersForOptions } from "./ordersFor";

/**
 * The clients and locations a practitioner orders for, chosen by typing part of a name or
 * code. The form value `ordersFor` holds the chosen IDs: a client's, or a location's for that
 * location only. It is not required: a practitioner may order for no client yet.
 */
export function OrdersForField({ clients }: { clients: readonly ClientView[] }) {
  const { control, getValues } = useFormContext<{ ordersFor: string[] }>();
  const options = useMemo(
    () => ordersForOptions(clients, getValues("ordersFor")),
    [clients, getValues],
  );
  return (
    <Controller
      control={control}
      name="ordersFor"
      render={({ field, fieldState }) => (
        <RecordPicker
          label="Orders for"
          name={field.name}
          inputRef={field.ref}
          selectionMode="multiple"
          options={options}
          value={field.value}
          onChange={field.onChange}
          chipLabel={(id) => linkLabel(clients, id)}
          placeholder="Client or location"
          description="The clients and locations this practitioner orders for. A client covers all its locations. Choosing one does not fill in or limit an order."
          errorMessage={fieldState.error?.message}
        />
      )}
    />
  );
}
