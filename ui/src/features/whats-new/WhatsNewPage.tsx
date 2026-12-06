import { useEffect, useRef, useState } from "react";
import { ToggleButton } from "react-aria-components";
import { Button } from "@/components/Button";
import { EmptyState } from "@/components/EmptyState";
import { Page, PageHeader } from "@/components/Page";
import type { SessionInfo } from "@/generated/SessionInfo";
import { CURRENT_SESSION, useCommandQuery } from "@/lib/commands";
import { ChangeCard } from "./ChangeCard";
import {
  type ChangeGroup,
  changeGroups,
  groupEntries,
  isUnread,
  markAllSeen,
  readSeen,
} from "./changelog";
import { clampPage, listChanges, pageCount, pageOf, releaseOf, UNRELEASED } from "./paging";
import { useReleasePage } from "./useReleasePage";
import styles from "./WhatsNew.module.css";

/**
 * What's new: every change recorded in `changelog.d/`, in the order of CHANGELOG.md, as cards:
 * the first on a page is featured, the rest sit in a grid, five to a page with Previous and
 * Next page. A chip per release (and All) narrows the list (ticket #5051). Opening it marks the
 * list as seen for this account on this computer; entries that were new when it opened keep a
 * "New" badge until the person leaves.
 */
export function WhatsNewPage({ groups = changeGroups }: { groups?: readonly ChangeGroup[] }) {
  const userId = useCommandQuery<SessionInfo | null>(CURRENT_SESSION).data?.userId;
  // What this person had seen before this visit; `undefined` until the session is known.
  const [seenAtOpen, setSeenAtOpen] = useState<string | null>();
  useEffect(() => {
    if (!userId) return;
    const before = readSeen(userId);
    // A repeated effect (StrictMode) keeps the first reading, taken before anything was marked.
    setSeenAtOpen((current) => (current === undefined ? before : current));
    markAllSeen(userId, groupEntries(groups));
  }, [userId, groups]);
  const { release: releaseParam, page: pageParam, chooseRelease, goToPage } = useReleasePage();
  const releases = groups.map(releaseOf);
  const release = releases.find((each) => each === releaseParam) ?? null;
  const changes = listChanges(groups, release);
  const pages = pageCount(changes);
  const page = clampPage(pageParam, pages);
  const { items } = pageOf(changes, page);
  // How many changes each release holds, for the menu.
  const counts = new Map(groups.map((group) => [releaseOf(group), groupEntries([group]).length]));
  // Another page starts at the top, not where the pager was (it is under the cards).
  const top = useRef<HTMLDivElement>(null);
  const shownPage = useRef(page);
  useEffect(() => {
    if (shownPage.current === page) return;
    shownPage.current = page;
    top.current?.scrollIntoView?.({ block: "start" });
  }, [page]);
  const pager = pages > 1 && (
    <nav aria-label="Pages" className={styles.pager}>
      <span className={styles.pagerStart}>
        {page > 1 && <Button onPress={() => goToPage(page - 1)}>Previous page</Button>}
      </span>
      <span>{`Page ${page} of ${pages}`}</span>
      <span className={styles.pagerEnd}>
        <Button isDisabled={page === pages} onPress={() => goToPage(page + 1)}>
          Next page
        </Button>
      </span>
    </nav>
  );
  return (
    <Page>
      <div ref={top}>
        <PageHeader
          title="What's new"
          description="Changes to this app, newest release first. Within a release, the changes with the most effect on your work come first."
        />
      </div>
      {groups.length === 0 ? (
        <EmptyState title="No changes are recorded yet" />
      ) : (
        <div className={styles.layout}>
          <nav aria-label="Release" className={styles.rail}>
            <RailItem
              label="All"
              count={groupEntries(groups).length}
              isSelected={release === null}
              onPress={() => chooseRelease(null)}
            />
            {releases.map((each) => (
              <RailItem
                key={each}
                label={each === UNRELEASED ? "Unreleased" : `Version ${each}`}
                count={counts.get(each) ?? 0}
                isSelected={release === each}
                onPress={() => chooseRelease(each)}
              />
            ))}
          </nav>
          <div className={styles.main}>
            <ul className={styles.cards}>
              {items.map(({ entry, release: own }, index) => (
                <ChangeCard
                  key={entry.id}
                  entry={entry}
                  release={own}
                  isNew={isUnread(entry, seenAtOpen ?? null)}
                  isFeatured={index === 0}
                />
              ))}
            </ul>
            {pager}
          </div>
        </div>
      )}
    </Page>
  );
}

/** One release in the left menu, with how many changes it holds. */
function RailItem({
  label,
  count,
  isSelected,
  onPress,
}: {
  label: string;
  count: number;
  isSelected: boolean;
  onPress: () => void;
}) {
  return (
    <ToggleButton isSelected={isSelected} onChange={onPress} className={styles.railItem}>
      <span>{label}</span>
      <span className={styles.railCount}>{count}</span>
    </ToggleButton>
  );
}
