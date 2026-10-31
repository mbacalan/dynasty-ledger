import { useSyncExternalStore } from "react";

export type Route =
  | { view: "home" }
  | { view: "quest"; id: string; objective?: string }
  | { view: "dialog"; id: string; node?: string }
  | { view: "flags"; id?: string }
  | { view: "achievements"; id?: string }
  | { view: "journal"; id?: string };

function subscribe(onChange: () => void) {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
}

function parse(hash: string): Route {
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
    default:
      return { view: "home" };
  }
}

export function useRoute(): Route {
  return parse(useSyncExternalStore(subscribe, () => window.location.hash));
}

export const href = {
  home: () => "#/",
  quest: (id: string, objective?: string) =>
    objective ? `#/quest/${id}/${objective}` : `#/quest/${id}`,
  dialog: (id: string, node?: string) => (node ? `#/dialog/${id}/${node}` : `#/dialog/${id}`),
  flags: (id?: string) => (id ? `#/flags/${id}` : "#/flags"),
  achievements: (id?: string) => (id ? `#/achievements/${id}` : "#/achievements"),
  journal: (mode?: "quests") => (mode ? `#/journal/${mode}` : "#/journal"),
};
