import { BookOpen, CircleHelp, Sparkles } from "lucide-react";
import type { Ref } from "react";
import { Menu, MenuItem, MenuTrigger, Popover } from "react-aria-components";
import { useNavigate } from "react-router";
import { Button } from "@/components/Button";
import { NameTip } from "@/components/NameTip";
import menuStyles from "@/features/auth/UserMenu.module.css";
import { useUnreadCount } from "@/features/whats-new/changelog";
import styles from "./HelpMenu.module.css";

/** Above this, the count on the icon reads "99+"; the accessible name keeps the number. */
const MAX_SHOWN = 99;

const shown = (unread: number) => (unread > MAX_SHOWN ? `${MAX_SHOWN}+` : unread);

/** The icon's name, with the number of changes the person has not seen yet. */
export function helpLabel(unread: number): string {
  if (unread === 0) return "Help";
  return `Help: ${unread} new ${unread === 1 ? "change" : "changes"}`;
}

/**
 * Help in the top bar for every signed-in person (ticket #5051): one "?" whose menu has Page
 * help, which opens or closes the help beside the page, and What's new. A count shows on the
 * icon and beside What's new while the list has entries newer than the newest one this person
 * has seen on this computer; opening the list clears it. A person's first visit records the
 * current list as seen, so it starts with none.
 */
export function HelpMenu({
  userId,
  triggerRef,
  isPageHelpOpen,
  onPageHelp,
}: {
  userId: string;
  /** The button, so the frame can return focus to it when page help closes. */
  triggerRef: Ref<HTMLButtonElement>;
  /** Page help is open, so its item closes it. */
  isPageHelpOpen: boolean;
  onPageHelp: () => void;
}) {
  const unread = useUnreadCount(userId);
  const navigate = useNavigate();
  return (
    <NameTip text="Help">
      <MenuTrigger>
        <Button variant="quiet" ref={triggerRef} aria-label={helpLabel(unread)}>
          <span className={styles.icon}>
            <CircleHelp aria-hidden="true" />
            {unread > 0 && (
              <span aria-hidden="true" className={styles.count}>
                {shown(unread)}
              </span>
            )}
          </span>
        </Button>
        <Popover placement="bottom end" className={menuStyles.popover}>
          <Menu className={menuStyles.menu} aria-label="Help">
            <MenuItem
              className={menuStyles.item}
              textValue={isPageHelpOpen ? "Close page help" : "Page help"}
              onAction={onPageHelp}
            >
              <BookOpen aria-hidden="true" className={menuStyles.icon} />
              {isPageHelpOpen ? "Close page help" : "Page help"}
            </MenuItem>
            <MenuItem
              className={menuStyles.item}
              textValue="What's new"
              onAction={() => navigate("/whats-new")}
            >
              <Sparkles aria-hidden="true" className={menuStyles.icon} />
              What's new
              {unread > 0 && <span className={styles.itemCount}>{shown(unread)} new</span>}
            </MenuItem>
          </Menu>
        </Popover>
      </MenuTrigger>
    </NameTip>
  );
}
