import type { ChangeEntry, ChangeGroup } from "./changelog";

/** How many changes one page of What's new lists: the featured one and two rows of three. */
const PAGE_SIZE = 7;

/** The `release` value of changes not yet in a release. */
export const UNRELEASED = "unreleased";

/** One change with the release it belongs to (`UNRELEASED` before one is cut). */
export interface ListedChange {
  entry: ChangeEntry;
  release: string;
}

/** The release of a group as the `release` parameter names it. */
export const releaseOf = (group: ChangeGroup) => group.release ?? UNRELEASED;

/**
 * The changes in the order the page shows them (release, then impact, newest first); only those
 * of `release` when one is named.
 */
export function listChanges(
  groups: readonly ChangeGroup[],
  release: string | null,
): ListedChange[] {
  return groups
    .filter((group) => release === null || releaseOf(group) === release)
    .flatMap((group) =>
      group.impacts.flatMap(({ entries }) =>
        entries.map((entry) => ({ entry, release: releaseOf(group) })),
      ),
    );
}

/** The page number in the address (`?page=2`), kept within the pages there are. */
export function clampPage(value: string | null, pages: number): number {
  const page = Number.parseInt(value ?? "", 10);
  return Number.isNaN(page) ? 1 : Math.min(Math.max(page, 1), pages);
}

/** How many pages the list needs, at least one. */
export const pageCount = (changes: readonly ListedChange[], size = PAGE_SIZE) =>
  Math.max(1, Math.ceil(changes.length / size));

/** The changes of one page, and how many pages the whole list needs (at least one). */
export function pageOf(
  changes: readonly ListedChange[],
  page: number,
  size = PAGE_SIZE,
): { items: ListedChange[]; pages: number } {
  return { items: changes.slice((page - 1) * size, page * size), pages: pageCount(changes, size) };
}
