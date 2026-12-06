import { useCallback } from "react";
import { useLocation, useSearchParams } from "react-router";

/**
 * The release chip and page of What's new, kept in the address (`?release=0.2.0&page=2`) so Back
 * and reload return to the same place. Choosing a release starts at its first page, which one
 * update of both parameters does; the address keeps the navigation state.
 */
export function useReleasePage() {
  const [params, setParams] = useSearchParams();
  const { state } = useLocation();
  const update = useCallback(
    (changes: Record<string, string | null>) =>
      setParams(
        (current) => {
          const next = new URLSearchParams(current);
          for (const [name, value] of Object.entries(changes)) {
            if (value === null) next.delete(name);
            else next.set(name, value);
          }
          return next;
        },
        { replace: true, state },
      ),
    [setParams, state],
  );
  return {
    release: params.get("release"),
    page: params.get("page"),
    chooseRelease: (release: string | null) => update({ release, page: null }),
    goToPage: (page: number) => update({ page: page === 1 ? null : String(page) }),
  };
}
