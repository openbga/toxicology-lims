import type { LucideIcon } from "lucide-react";
import { Navigate, type RouteObject } from "react-router";
import { PageIconContext } from "@/components/Page/PageIcon";
import { AriaRouter } from "@/lib/AriaRouter";
import { detailScreens } from "./detailScreens";
import { GALLERY_PATH, HOME_PATH, navigation, type PageLoader } from "./navigation";

/**
 * A route whose screen module loads on first navigation. The router waits for it before it
 * changes the location, so the screen arrives with its heading in place.
 */
function lazyRoute(path: string, page: PageLoader, icon?: LucideIcon): RouteObject {
  return {
    path,
    lazy: async () => {
      const Screen = await page();
      return {
        Component: () => (
          <PageIconContext value={icon}>
            <Screen />
          </PageIconContext>
        ),
      };
    },
  };
}

// `import.meta.env.DEV` is false in builds, so the gallery chunk is left out of the bundle.
const devRoutes: RouteObject[] = import.meta.env.DEV
  ? [
      lazyRoute(GALLERY_PATH, () =>
        import("@/features/gallery/ComponentGallery").then((m) => m.ComponentGallery),
      ),
    ]
  : [];

const screens: readonly {
  path: string;
  page: PageLoader;
  tabbed?: boolean;
  icon?: LucideIcon;
}[] = [...navigation.flatMap((section) => section.screens), ...detailScreens];

/**
 * The screens one tab shows, each loading when first opened. Every tab runs its own router on
 * these routes (`app/tabs`), so a tab keeps its page, filters and typed input while another
 * tab is shown. The frame and the sign-in screens load with the app.
 */
export const tabRoutes: RouteObject[] = [
  {
    element: <AriaRouter />,
    // Nothing to show while the first screen's module loads; it is local and takes milliseconds.
    hydrateFallbackElement: null,
    children: [
      { index: true, element: <Navigate to={HOME_PATH} replace /> },
      // The single Catalog screen became the Test catalog area's four directories.
      {
        path: "/configuration/catalog",
        element: <Navigate to="/configuration/orderables" replace />,
      },
      ...devRoutes,
      ...screens.map(({ path, page, tabbed, icon }) =>
        lazyRoute(tabbed ? `${path}/:tab?` : path, page, icon),
      ),
      { path: "*", element: <Navigate to="/" replace /> },
    ],
  },
];
