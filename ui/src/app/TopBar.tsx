import type { Ref } from "react";
import { BrandLockup } from "@/components/BrandLockup";
import { UserMenu } from "@/features/auth/UserMenu";
import { ListenerSummary } from "@/features/listeners/ListenerStatus";
import { HealthIndicator } from "@/features/operations/frame/HealthIndicator";
import type { SessionInfo } from "@/generated/SessionInfo";
import styles from "./AppShell.module.css";
import { HelpMenu } from "./HelpMenu";
import { ScanField } from "./ScanField";

/**
 * The top bar (ticket #5051): the name of the application at the left; the scan field, wide, at
 * the centre for people who look up containers; and four compact items at the right: the host's
 * health and the analyzers, each an icon or chip with a colored dot that opens the detail, Help
 * (page help and What's new) and the user menu. Color asks for attention only when something
 * needs it. Showing or hiding a control is presentation; the engine checks every command.
 */
export function TopBar({
  session,
  helpTrigger,
  isHelpOpen,
  onHelp,
}: {
  session: SessionInfo;
  helpTrigger: Ref<HTMLButtonElement>;
  isHelpOpen: boolean;
  onHelp: () => void;
}) {
  return (
    <header className={styles.topBar}>
      <BrandLockup />
      <div className={styles.topBarCenter}>
        {session.capabilities.includes("accession") && <ScanField />}
      </div>
      <div className={styles.topBarEnd}>
        <HealthIndicator />
        <ListenerSummary />
        <HelpMenu
          userId={session.userId}
          triggerRef={helpTrigger}
          isPageHelpOpen={isHelpOpen}
          onPageHelp={onHelp}
        />
        <UserMenu session={session} />
      </div>
    </header>
  );
}
