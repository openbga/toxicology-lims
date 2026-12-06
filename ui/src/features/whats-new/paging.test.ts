import { describe, expect, it } from "vitest";
import type { ChangeEntry, ChangeGroup } from "./changelog";
import { clampPage, listChanges, pageOf, UNRELEASED } from "./paging";

function entry(n: number): ChangeEntry {
  return {
    id: `2026-12-0${n}-synthetic-${n}`,
    date: `2026-12-0${n}`,
    type: "changed",
    impact: "medium",
    title: `Change ${n}`,
    summary: "Synthetic.",
  };
}

const GROUPS: ChangeGroup[] = [
  {
    release: null,
    from: "2026-12-01",
    to: "2026-12-03",
    impacts: [
      { impact: "high", entries: [entry(1), entry(2)] },
      { impact: "low", entries: [entry(3)] },
    ],
  },
  {
    release: "0.2.0",
    from: "2026-11-01",
    to: "2026-11-01",
    impacts: [{ impact: "low", entries: [entry(4), entry(5), entry(6)] }],
  },
];

const titles = (changes: { entry: ChangeEntry }[]) => changes.map(({ entry }) => entry.title);

describe("listChanges", () => {
  it("lists every change with its release, or only those of one release", () => {
    const all = listChanges(GROUPS, null);
    expect(titles(all)).toEqual([
      "Change 1",
      "Change 2",
      "Change 3",
      "Change 4",
      "Change 5",
      "Change 6",
    ]);
    expect(all.map(({ release }) => release)).toEqual([
      UNRELEASED,
      UNRELEASED,
      UNRELEASED,
      "0.2.0",
      "0.2.0",
      "0.2.0",
    ]);
    expect(titles(listChanges(GROUPS, "0.2.0"))).toEqual(["Change 4", "Change 5", "Change 6"]);
    expect(listChanges(GROUPS, "9.9.9")).toEqual([]);
  });
});

describe("pageOf", () => {
  it("takes the next changes and counts the pages", () => {
    const all = listChanges(GROUPS, null);
    const first = pageOf(all, 1, 4);
    expect(first.pages).toBe(2);
    expect(titles(first.items)).toEqual(["Change 1", "Change 2", "Change 3", "Change 4"]);
    expect(titles(pageOf(all, 2, 4).items)).toEqual(["Change 5", "Change 6"]);
  });

  it("is one empty page without changes", () => {
    expect(pageOf([], 1)).toEqual({ items: [], pages: 1 });
  });
});

describe("clampPage", () => {
  it("keeps the number within the pages and falls back to the first", () => {
    expect(clampPage(null, 3)).toBe(1);
    expect(clampPage("abc", 3)).toBe(1);
    expect(clampPage("0", 3)).toBe(1);
    expect(clampPage("2", 3)).toBe(2);
    expect(clampPage("9", 3)).toBe(3);
  });
});
