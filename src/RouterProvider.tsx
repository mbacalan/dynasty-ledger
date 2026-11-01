import { type ReactNode, useEffect, useMemo, useState, useTransition } from "react";
import { NavigationPendingContext, parseRoute, RouteContext } from "./routing.ts";

/**
 * Hash routing where navigating is a transition: the current page stays on screen until the
 * next one has its data, instead of flashing a loading message. useSyncExternalStore can't do
 * that, because its updates are always urgent.
 */
export function RouterProvider({ children }: { children: ReactNode }) {
  const [hash, setHash] = useState(() => window.location.hash);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    const onChange = () => startTransition(() => setHash(window.location.hash));
    window.addEventListener("hashchange", onChange);
    return () => window.removeEventListener("hashchange", onChange);
  }, []);

  // Kept stable while only `pending` changes, so route readers don't re-render for it.
  const route = useMemo(() => parseRoute(hash), [hash]);
  return (
    <RouteContext value={route}>
      <NavigationPendingContext value={pending}>{children}</NavigationPendingContext>
    </RouteContext>
  );
}
