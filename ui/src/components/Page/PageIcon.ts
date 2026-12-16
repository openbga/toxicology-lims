import type { LucideIcon } from "lucide-react";
import { createContext } from "react";

/**
 * The navigation icon of the screen being shown, set by the route (`app/routes.tsx`), so a
 * list page's header draws it in a tile without each page naming it. Record pages and screens
 * reached from other screens have none.
 */
export const PageIconContext = createContext<LucideIcon | undefined>(undefined);
