import type { ReactNode } from "react";
import { RouterProvider } from "react-aria-components";
import { type NavigateOptions, Outlet, useHref, useNavigate } from "react-router";

declare module "react-aria-components" {
  interface RouterConfig {
    routerOptions: NavigateOptions;
  }
}

/**
 * Lets react-aria links, tabs, breadcrumbs and menu items navigate inside the router, with
 * react-router's navigation options (such as `state`) as their `routerOptions`. Used by the
 * frame around each tab's router (`app/tabs`) and by `AriaRouter`.
 */
export function AriaLinks({ children }: { children: ReactNode }) {
  const navigate = useNavigate();
  return (
    <RouterProvider navigate={(path, options) => void navigate(path, options)} useHref={useHref}>
      {children}
    </RouterProvider>
  );
}

/**
 * The root route's element of each tab's routes in the app (`app/routes.tsx`) and in screen
 * tests (`lib/test/router`).
 */
export function AriaRouter() {
  return (
    <AriaLinks>
      <Outlet />
    </AriaLinks>
  );
}
