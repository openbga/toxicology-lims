import type { LucideIcon } from "lucide-react";
import { Check } from "lucide-react";
import { Menu, MenuItem, Popover, type PopoverProps } from "react-aria-components";
import styles from "./RowActions.module.css";

/** One action on a record, taken from the record's `allowedActions`. */
export interface ActionItem {
  /** Stable key, such as the engine's action name. */
  id: string;
  /** What the action does, in laboratory terms, such as "Withdraw lot". */
  label: string;
  /** Runs when the item is chosen; usually opens the action's dialog. */
  onAction: () => void;
  /** `danger` for destructive actions: red text, never a red fill. */
  variant?: "danger";
  /** Starts a group below a line, such as a destructive action kept apart from the rest. */
  isSeparated?: boolean;
  /** Shown but not available, such as Close other tabs with one tab open. */
  isDisabled?: boolean;
  /** The keyboard shortcut for the action, shown at the right, such as "Ctrl+W". */
  shortcut?: string;
  /** An icon in front of the label; give one to every item of a menu, or to none. */
  icon?: LucideIcon;
}

/**
 * The popover menu shared by `RowActions` and `MoreActions`, placed inside a `MenuTrigger`.
 * The first item takes focus when it opens, so the keyboard can act at once. With `selectedId`
 * it is a choice of one, such as a width: the chosen item shows a check mark, and `null`
 * checks none. Placed without a `MenuTrigger`, such as at the pointer for a right click, it takes
 * `popover` (the anchor and the open state) and a `label`, since no button names it.
 */
export function ActionMenu({
  items,
  selectedId,
  placement = "bottom end",
  popover,
  label,
}: {
  items: readonly ActionItem[];
  selectedId?: string | null;
  /** Where the menu opens from its button; the default lines its right edge up with the button. */
  placement?: "bottom end" | "bottom start";
  popover?: Pick<PopoverProps, "triggerRef" | "isOpen" | "onOpenChange">;
  label?: string;
}) {
  const choice = selectedId !== undefined;
  return (
    <Popover placement={placement} className={styles.popover} {...popover}>
      <Menu
        items={items}
        autoFocus="first"
        aria-label={label}
        className={styles.menu}
        selectionMode={choice ? "single" : undefined}
        disallowEmptySelection={choice}
        selectedKeys={choice && selectedId !== null ? [selectedId] : []}
      >
        {(item) => (
          <MenuItem
            id={item.id}
            textValue={item.label}
            isDisabled={item.isDisabled}
            onAction={item.onAction}
            className={[
              styles.item,
              item.variant === "danger" && styles.danger,
              item.isSeparated && styles.separated,
            ]
              .filter(Boolean)
              .join(" ")}
          >
            {({ isSelected }) => (
              <>
                {choice && (
                  <Check
                    aria-hidden="true"
                    className={styles.check}
                    visibility={isSelected ? "visible" : "hidden"}
                  />
                )}
                {item.icon && <item.icon aria-hidden="true" className={styles.icon} />}
                {item.label}
                {item.shortcut && <span className={styles.shortcut}>{item.shortcut}</span>}
              </>
            )}
          </MenuItem>
        )}
      </Menu>
    </Popover>
  );
}
