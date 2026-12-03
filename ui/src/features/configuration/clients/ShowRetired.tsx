import { ToggleButton } from "@/components/ToggleButton";

/** The toggle beside a section's title that includes the retired rows. */
export function ShowRetired({
  isSelected,
  onChange,
}: {
  isSelected: boolean;
  onChange: (show: boolean) => void;
}) {
  return (
    <ToggleButton isSelected={isSelected} onChange={onChange}>
      Show retired
    </ToggleButton>
  );
}
