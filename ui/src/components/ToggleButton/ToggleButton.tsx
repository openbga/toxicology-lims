import { Check } from "lucide-react";
import type { ReactNode } from "react";
import { ToggleButton as AriaToggleButton } from "react-aria-components";
import styles from "./ToggleButton.module.css";

interface ToggleButtonProps {
  children: ReactNode;
  isSelected: boolean;
  onChange: (isSelected: boolean) => void;
}

/**
 * A button that switches one setting on and off, such as "Show retired": a check mark shows
 * while it is on. It looks like a secondary `Button` and is announced as pressed.
 */
export function ToggleButton({ children, isSelected, onChange }: ToggleButtonProps) {
  return (
    <AriaToggleButton isSelected={isSelected} onChange={onChange} className={styles.toggle}>
      {children}
      {isSelected && <Check aria-hidden="true" />}
    </AriaToggleButton>
  );
}
