import { type RefObject, useCallback, useState } from "react";
import { RouterProvider } from "react-router";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { TabIdContext } from "@/lib/unsavedForms";
import appShell from "../AppShell.module.css";
import { PointMenu } from "./PointMenu";
import { TabBar } from "./TabBar";
import styles from "./TabBar.module.css";
import { type TabLabel, TabPanel } from "./TabPanel";
import { useLinkOpening, useTabShortcuts } from "./useTabInteractions";
import type { TabsApi } from "./useTabs";

/**
 * The main area: the tab bar and, under it, every open tab's page. Each page runs in its own
 * router and stays mounted while another tab shows, so it keeps its filters, scroll position
 * and typed input. The frame (top bar, navigation) is a sibling, under its own router for the
 * shown tab (`ChromeRouter`). Closing a tab with unsaved input asks first.
 */
export function TabHost({
  tabs,
  mainRef,
}: {
  tabs: TabsApi;
  mainRef: RefObject<HTMLElement | null>;
}) {
  const [titles, setTitles] = useState<Record<string, TabLabel>>({});
  const onTitle = useCallback(
    (id: string, label: TabLabel) =>
      setTitles((known) => {
        const old = known[id];
        return old?.title === label.title && old.tip === label.tip
          ? known
          : { ...known, [id]: label };
      }),
    [],
  );
  useTabShortcuts(tabs);
  const links = useLinkOpening(tabs);
  const dirty = (tabs.pendingClose ?? []).filter((id) => tabs.withUnsavedInput.has(id));
  return (
    <main id="main" ref={mainRef} tabIndex={-1} className={appShell.main}>
      <TabBar tabs={tabs} titles={titles} />
      <div className={styles.panels}>
        {tabs.tabs.map((tab) => (
          <TabPanel
            key={tab.id}
            id={tab.id}
            router={tab.router}
            isActive={tab.id === tabs.activeId}
            onTitle={onTitle}
          >
            <TabIdContext.Provider value={tab.id}>
              <RouterProvider router={tab.router} />
            </TabIdContext.Provider>
          </TabPanel>
        ))}
      </div>
      {links.menu && (
        <PointMenu
          at={links.menu}
          label="Link actions"
          items={[
            {
              id: "open-in-new-tab",
              label: "Open in new tab",
              onAction: () => links.menu && tabs.open(links.menu.href, tabs.activeId),
            },
          ]}
          onClose={links.closeMenu}
        />
      )}
      <ConfirmDialog
        title="Close tab without saving?"
        isOpen={tabs.pendingClose !== null}
        onOpenChange={(isOpen) => {
          if (!isOpen) tabs.cancelClose();
        }}
        confirmLabel="Close without saving"
        onConfirm={tabs.confirmClose}
      >
        <p>
          {dirty.length === 1
            ? `What you typed in “${titles[dirty[0] as string]?.title || "this tab"}” is not saved. If you close the tab, it is lost.`
            : `What you typed in ${dirty.length} tabs is not saved. If you close them, it is lost.`}
        </p>
      </ConfirmDialog>
    </main>
  );
}
