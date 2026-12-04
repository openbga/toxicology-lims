import {
  lazy,
  type RefObject,
  Suspense,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import { BrandLockup } from "@/components/BrandLockup";
import { LoadingState } from "@/components/LoadingState";
import { RecentLookupsProvider } from "@/features/accessioning/specimens/recentLookups";
import { UserMenu } from "@/features/auth/UserMenu";
import { ListenerSummary } from "@/features/listeners/ListenerStatus";
import { HealthIndicator } from "@/features/operations/frame/HealthIndicator";
import { OperationsBanners } from "@/features/operations/frame/OperationsBanners";
import { StarterBanner } from "@/features/starter/StarterBanner";
import { WhatsNewLink } from "@/features/whats-new/WhatsNewLink";
import type { LaboratoryProfileView } from "@/generated/LaboratoryProfileView";
import type { SessionInfo } from "@/generated/SessionInfo";
import { GET_LABORATORY_PROFILE, useCommandQuery } from "@/lib/commands";
import { LabTimeZoneContext } from "@/lib/format";
import { useRememberLabTimeZone } from "@/lib/lastLabTimeZone";
import { OpenInNewTabContext } from "@/lib/openInNewTab";
import styles from "./AppShell.module.css";
import { helpGridStyle, PageHelpButton } from "./help/HelpResize";
import { useHelpLayout } from "./help/useHelpLayout";
import { HOME_PATH } from "./navigation";
import { ScanField } from "./ScanField";
import { Sidebar } from "./Sidebar";
import { ChromeRouter, useTabLocation } from "./tabs/ChromeRouter";
import { TabHost } from "./tabs/TabHost";
import type { TabRouter } from "./tabs/tabsState";
import { useTabs } from "./tabs/useTabs";
import { usePageHeading } from "./usePageHeading";

const PageHelp = lazy(() => import("./help/PageHelp").then((m) => ({ default: m.PageHelp })));

/** Where the first tab opens and who hears which tab is shown; tests set both. */
export interface ShellStart {
  initialPath?: string;
  onActiveRouter?: (router: TabRouter) => void;
}

/**
 * The signed-in frame: a skip link, the top bar, notices every person must see, the side
 * navigation and the tabs with their pages. The top bar shows the scan field (for people who
 * look up containers), What's new, page help, the host's health, one analyzer summary and the
 * user menu. Every screen shows times in the laboratory's time zone; until a profile names
 * one, they show in UTC and the frame says so. Banners (an open recovery reconciliation, an
 * unaccepted version) sit under the top bar. Showing or hiding a control is presentation; the
 * engine checks every command. State kept for the signed-in person only, such as Container
 * lookup's recent lookups, lives in this frame, which unmounts on sign-out and on lock; the
 * tab list survives a lock (`lib/tabStore`). The frame's links and page help follow the tab
 * that is shown (`ChromeRouter`).
 */
export function AppShell({
  session,
  initialPath = HOME_PATH,
  onActiveRouter,
}: { session: SessionInfo } & ShellStart) {
  const profile = useCommandQuery<LaboratoryProfileView | null>(GET_LABORATORY_PROFILE);
  useRememberLabTimeZone(profile.data?.timeZone);
  const main = useRef<HTMLElement>(null);
  const helpPane = useRef<HTMLDivElement>(null);
  const helpTrigger = useRef<HTMLButtonElement>(null);
  const helpId = useId();
  const [helpState, setHelpState] = useState<"unopened" | "open" | "closed">("unopened");
  const helpOpen = helpState === "open";
  const helpLayout = useHelpLayout(main, helpPane, helpOpen);
  const tabs = useTabs(session.userId, initialPath);
  const router = tabs.activeTab.router;
  const { open: openTab, activeId } = tabs;
  const openInNewTab = useCallback((path: string) => openTab(path, activeId), [openTab, activeId]);
  const { pathname } = useTabLocation(router);
  usePageHeading(main, `${tabs.activeId}:${pathname}`);
  useEffect(() => onActiveRouter?.(router), [onActiveRouter, router]);
  function closeHelp() {
    setHelpState("closed");
    helpTrigger.current?.focus();
  }
  return (
    <LabTimeZoneContext.Provider value={profile.data?.timeZone ?? null}>
      <RecentLookupsProvider>
        <div
          className={styles.shell}
          data-help-open={helpOpen}
          // Runtime panel geometry from the resize control.
          style={helpGridStyle(helpLayout, helpOpen)}
        >
          {/* A button, not a `#main` link: the window's address is not for the page's anchors. */}
          <button type="button" className={styles.skipLink} onClick={() => main.current?.focus()}>
            Skip to main content
          </button>
          <ChromeRouter router={router}>
            <TopBar
              session={session}
              help={{ trigger: helpTrigger, open: helpOpen, id: helpId }}
              onHelp={() => (helpOpen ? closeHelp() : setHelpState("open"))}
            />
            <section aria-label="Notices" className={styles.notices}>
              <TimeZoneNote profile={profile.data} isError={profile.isError} />
              <OperationsBanners />
              <StarterBanner />
            </section>
            <Sidebar capabilities={session.capabilities} />
          </ChromeRouter>
          <OpenInNewTabContext.Provider value={openInNewTab}>
            <TabHost tabs={tabs} mainRef={main} />
          </OpenInNewTabContext.Provider>
          <div ref={helpPane} id={helpId} className={styles.help} hidden={!helpOpen}>
            {helpState !== "unopened" && (
              <ChromeRouter router={router}>
                <Suspense fallback={<LoadingState />}>
                  <PageHelp
                    isOpen={helpOpen}
                    onClose={closeHelp}
                    layout={helpLayout}
                    controls={helpId}
                  />
                </Suspense>
              </ChromeRouter>
            )}
          </div>
        </div>
      </RecentLookupsProvider>
    </LabTimeZoneContext.Provider>
  );
}

function TopBar({
  session,
  help,
  onHelp,
}: {
  session: SessionInfo;
  help: { trigger: RefObject<HTMLButtonElement | null>; open: boolean; id: string };
  onHelp: () => void;
}) {
  return (
    <header className={styles.topBar}>
      <BrandLockup />
      {session.capabilities.includes("accession") && <ScanField />}
      <div className={styles.topBarEnd}>
        <WhatsNewLink userId={session.userId} />
        <PageHelpButton
          buttonRef={help.trigger}
          open={help.open}
          controls={help.id}
          onPress={onHelp}
        />
        <HealthIndicator />
        <ListenerSummary />
        <UserMenu session={session} />
      </div>
    </header>
  );
}

function TimeZoneNote({
  profile,
  isError,
}: {
  profile: LaboratoryProfileView | null | undefined;
  isError: boolean;
}) {
  if (profile === null) {
    return (
      <p className={styles.zoneNote}>
        Times show in UTC until the laboratory profile and its time zone are set.
      </p>
    );
  }
  if (isError) {
    return (
      <p className={styles.zoneNote}>
        Times show in UTC: the laboratory time zone could not be read.
      </p>
    );
  }
  return null;
}
