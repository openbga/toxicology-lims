import { beforeEach, describe, expect, it } from "vitest";
import { dropHeldTabs, holdTabsForLock, leaveTabs, type SavedTabs, takeHeldTabs } from "./tabStore";

const TABS: SavedTabs = {
  userId: "user-1",
  paths: ["/orders?find=A1", "/interfaces/logs"],
  active: 1,
};

describe("tabs kept through a lock", () => {
  beforeEach(dropHeldTabs);

  it("returns the same person's tabs once after a lock", () => {
    leaveTabs(TABS);
    holdTabsForLock();
    expect(takeHeldTabs("user-1")).toEqual(TABS);
    expect(takeHeldTabs("user-1")).toBeNull();
  });

  it("keeps nothing for another person", () => {
    leaveTabs(TABS);
    holdTabsForLock();
    expect(takeHeldTabs("user-2")).toBeNull();
    expect(takeHeldTabs("user-1")).toBeNull();
  });

  it("keeps nothing when the frame left without a lock, such as on sign-out", () => {
    leaveTabs(TABS);
    expect(takeHeldTabs("user-1")).toBeNull();
  });

  it("drops the tabs when the session ends while locked", () => {
    leaveTabs(TABS);
    holdTabsForLock();
    dropHeldTabs();
    expect(takeHeldTabs("user-1")).toBeNull();
  });
});
