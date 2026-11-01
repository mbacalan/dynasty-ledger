import { useSyncExternalStore } from "react";
import { glideTo } from "../scroll.ts";
import styles from "./BackToTop.module.css";

function subscribe(onChange: () => void) {
  addEventListener("scroll", onChange, { passive: true });
  addEventListener("resize", onChange);
  return () => {
    removeEventListener("scroll", onChange);
    removeEventListener("resize", onChange);
  };
}

const scrolledDown = () => window.scrollY > window.innerHeight;

/** A floating "back to top" button, shown once the page is scrolled past its first screen. */
export function BackToTop() {
  const shown = useSyncExternalStore(subscribe, scrolledDown, () => false);
  if (!shown) return null;
  return (
    <button
      type="button"
      className={styles.backToTop}
      aria-label="Back to top"
      title="Back to top"
      onClick={() => glideTo("top")}
    >
      <svg viewBox="0 0 16 16" aria-hidden="true">
        <path d="M3 10.5 8 5.5l5 5" fill="none" stroke="currentColor" strokeWidth="1.6" />
      </svg>
    </button>
  );
}
