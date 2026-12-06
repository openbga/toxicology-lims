import type { ReactNode } from "react";
import { Tooltip, TooltipTrigger } from "react-aria-components";
import tooltipStyles from "@/lib/cellTooltip.module.css";

/**
 * Shows `text` under a control on hover and focus, such as the name of an icon-only button.
 * `children` is the control: a button, or a menu or dialog trigger whose button is the first
 * focusable element.
 */
export function NameTip({ text, children }: { text: string; children: ReactNode }) {
  return (
    <TooltipTrigger>
      {children}
      <Tooltip placement="bottom" className={tooltipStyles.tooltip}>
        {text}
      </Tooltip>
    </TooltipTrigger>
  );
}
