import { createContext, use } from "react";
import { REMEMBRANCER } from "./features.ts";

export type Route =
  | { view: "home" }
  | { view: "quest"; id: string; objective?: string }
  | { view: "dialog"; id: string; node?: string }
  | { view: "flags"; id?: string }
  | { view: "achievements"; id?: string }
  | { view: "journal"; id?: string }
  | { view: "remembrancer" };

export function parseRoute(hash: string): Route {
  const [view, id, node] = hash.replace(/^#\/?/, "").split("/");
  switch (view) {
    case "quest":
      return id ? { view, id, objective: node } : { view: "home" };
    case "dialog":
      return id ? { view, id, node } : { view: "home" };
    case "flags":
    case "achievements":
    case "journal":
      return { view, id };
    case "remembrancer":
      return REMEMBRANCER ? { view } : { view: "home" };
    default:
      return { view: "home" };
  }
}

export const RouteContext = createContext<Route | null>(null);
/** True while a navigation waits for the next page's data (the current page stays meanwhile). */
export const NavigationPendingContext = createContext(false);

export function useRoute(): Route {
  const route = use(RouteContext);
  if (!route) throw new Error("useRoute must be used inside <RouterProvider>");
  return route;
}

export function useNavigationPending(): boolean {
  return use(NavigationPendingContext);
}

/** What a deep link points at within its page: an objective, line, counter or achievement. */
export function focusOf(route: Route): string | undefined {
  switch (route.view) {
    case "quest":
      return route.objective;
    case "dialog":
      return route.node;
    case "flags":
    case "achievements":
      return route.id;
    default:
      return undefined;
  }
}

export function useFocus(): string | undefined {
  return focusOf(useRoute());
}

export const href = {
  home: () => "#/",
  quest: (id: string, objective?: string) =>
    objective ? `#/quest/${id}/${objective}` : `#/quest/${id}`,
  dialog: (id: string, node?: string) => (node ? `#/dialog/${id}/${node}` : `#/dialog/${id}`),
  flags: (id?: string) => (id ? `#/flags/${id}` : "#/flags"),
  achievements: (id?: string) => (id ? `#/achievements/${id}` : "#/achievements"),
  journal: (mode?: "quests") => (mode ? `#/journal/${mode}` : "#/journal"),
  remembrancer: () => "#/remembrancer",
};
