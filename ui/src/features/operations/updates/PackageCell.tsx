import { useRef } from "react";
import { Tooltip, TooltipTriggerStateContext, VisuallyHidden } from "react-aria-components";
import type { UpdateApprovalView } from "@/generated/UpdateApprovalView";
import tooltipStyles from "@/lib/cellTooltip.module.css";
import { useCellTooltip } from "@/lib/useCellTooltip";
import { packageLabel, shortDigest, sizeText } from "./packageLabels";
import styles from "./updates.module.css";

/**
 * The package as product and platform; hovering it, or focusing its cell, shows the full file
 * name with its SHA-256 and size. Screen readers hear the same with the cell.
 */
export function PackageCell({ approval }: { approval: UpdateApprovalView }) {
  const ref = useRef<HTMLSpanElement>(null);
  const state = useCellTooltip(ref);
  const facts = `SHA-256 ${shortDigest(approval.packageSha256)} · ${sizeText(approval.packageSizeBytes)}`;
  return (
    <>
      <span
        ref={ref}
        aria-hidden="true"
        className={tooltipStyles.trigger}
        onPointerEnter={() => state.open()}
        onPointerLeave={() => state.close()}
      >
        {packageLabel(approval.packageFileName)}
      </span>
      <VisuallyHidden>{`${approval.packageFileName}. ${facts}`}</VisuallyHidden>
      <TooltipTriggerStateContext.Provider value={state}>
        <Tooltip triggerRef={ref} placement="bottom start" className={tooltipStyles.tooltip}>
          <div className={styles.packageTooltip}>
            <span>{approval.packageFileName}</span>
            <span className={styles.packageFacts}>{facts}</span>
          </div>
        </Tooltip>
      </TooltipTriggerStateContext.Provider>
    </>
  );
}
