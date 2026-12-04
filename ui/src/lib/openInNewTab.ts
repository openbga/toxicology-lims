import { createContext, useContext } from "react";
import { useNavigate } from "react-router";

/** The application window's way to show a page in a new tab; absent outside the window. */
export const OpenInNewTabContext = createContext<((path: string) => void) | null>(null);

/**
 * Opens an application page in a new tab beside the shown one, so the person keeps the page
 * they are on. Without the window's tabs (a test, a single page) it opens the page in place.
 */
export function useOpenInNewTab(): (path: string) => void {
  const openInTab = useContext(OpenInNewTabContext);
  const navigate = useNavigate();
  return openInTab ?? ((path) => void navigate(path));
}
