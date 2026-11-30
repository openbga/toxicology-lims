import { useEffect } from "react";

/** Fields where the usual Cut / Copy / Paste menu stays: text inputs, text areas and editable text. */
const EDITABLE =
  'input:not([type="checkbox"]):not([type="radio"]):not([type="button"]):not([type="submit"]):not([type="reset"]):not([type="range"]), textarea, [contenteditable]:not([contenteditable="false"])';

/** Whether a right click on `target` is on a text field, where the field's own menu is useful. */
export function isTextField(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest(EDITABLE) !== null;
}

/**
 * Keeps the web view's built-in browser menu (Open link in new window, Save link as, Copy
 * link, Inspect and the like) from showing anywhere in the window, except in text fields,
 * which keep Cut / Copy / Paste (ticket #4956). Its actions either do nothing here or expose an
 * internal address; the application offers its own menus where one is needed. Mounted once, by
 * `App`.
 */
export function useNoBrowserMenu() {
  // Synchronizes with a document event, which lives outside React.
  useEffect(() => {
    const suppress = (event: MouseEvent) => {
      if (!isTextField(event.target)) event.preventDefault();
    };
    document.addEventListener("contextmenu", suppress, true);
    return () => document.removeEventListener("contextmenu", suppress, true);
  }, []);
}
