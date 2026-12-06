import { OPEN_PARAM } from "@/lib/openRecord";

/** A screen's address with one record open in its side panel; the ID is encoded. */
export const openPath = (path: string, id: string) =>
  `${path}?${new URLSearchParams({ [OPEN_PARAM]: id })}`;
