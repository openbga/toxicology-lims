import { Checkbox } from "@/components/Checkbox";

/** The toggle beside a section's title that includes the retired rows. */
export function ShowRetired({
  isSelected,
  onChange,
}: {
  isSelected: boolean;
  onChange: (show: boolean) => void;
}) {
  return (
    <Checkbox isSelected={isSelected} onChange={onChange}>
      Show retired
    </Checkbox>
  );
}
