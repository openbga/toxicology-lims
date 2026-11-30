import { useRef } from "react";
import { type ActionItem, ActionMenu } from "@/components/RowActions/ActionMenu";
import styles from "./TabBar.module.css";

export interface MenuPoint {
  x: number;
  y: number;
}

/**
 * An application menu opened at the pointer by a right click (or by Shift+F10 on the focused
 * item), in place of the browser's. Choosing an item or pressing Escape closes it.
 */
export function PointMenu({
  at,
  label,
  items,
  onClose,
}: {
  at: MenuPoint;
  label: string;
  items: readonly ActionItem[];
  onClose: () => void;
}) {
  const anchor = useRef<HTMLSpanElement>(null);
  const closing = items.map((item) => ({
    ...item,
    onAction: () => {
      onClose();
      item.onAction();
    },
  }));
  return (
    <>
      {/* Runtime pointer position for the menu to open from; the styling stays in the CSS module. */}
      <span
        ref={anchor}
        aria-hidden="true"
        className={styles.anchor}
        style={{ left: at.x, top: at.y }}
      />
      <ActionMenu
        items={closing}
        label={label}
        placement="bottom start"
        popover={{
          triggerRef: anchor,
          isOpen: true,
          onOpenChange: (isOpen) => {
            if (!isOpen) onClose();
          },
        }}
      />
    </>
  );
}
