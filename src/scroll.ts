import { useEffect } from "react";

/** Centres the element with this id once it has rendered, such as the target of a deep link. */
export function useScrollIntoView(
  elementId: string | undefined,
  behavior: ScrollBehavior = "auto",
) {
  useEffect(() => {
    if (elementId)
      document.getElementById(elementId)?.scrollIntoView({ block: "center", behavior });
  }, [elementId, behavior]);
}

const DURATION = 300;
let glide = 0;

/**
 * Scrolls the page to an element (respecting its `scroll-margin-top`), or to the top, in a short
 * fixed-length glide. The browser's own smooth scroll gets slow over long pages. Sections that
 * render lazily (`content-visibility`) change height mid-flight, so the target is re-measured
 * every frame. Any user scroll input stops the glide.
 */
export function glideTo(target: HTMLElement | "top") {
  const goal = () => {
    if (target === "top") return 0;
    const margin = parseFloat(getComputedStyle(target).scrollMarginTop) || 0;
    return target.getBoundingClientRect().top + window.scrollY - margin;
  };
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
    window.scrollTo({ top: goal(), behavior: "instant" });
    return;
  }

  const id = ++glide;
  const from = window.scrollY;
  const start = performance.now();
  const stop = () => {
    if (glide === id) glide++;
  };
  const inputs = ["wheel", "touchstart", "keydown"] as const;
  inputs.forEach((type) => addEventListener(type, stop, { passive: true, once: true }));

  const finish = () => inputs.forEach((type) => removeEventListener(type, stop));

  const step = (now: number) => {
    // Stopped by input or replaced by a newer glide.
    if (glide !== id) return finish();
    const p = Math.min(1, (now - start) / DURATION);
    const eased = 1 - (1 - p) ** 3;
    window.scrollTo({ top: from + (goal() - from) * eased, behavior: "instant" });
    if (p < 1) return requestAnimationFrame(step);
    stop();
    finish();
  };
  requestAnimationFrame(step);
}
