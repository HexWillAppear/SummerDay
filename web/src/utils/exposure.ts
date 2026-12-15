import { useEffect } from "react";

// Only entries which actually intersect the unobscured reader count as read.
// Freeze the unread view's membership in App so marking one item never scrolls
// the next one into view and accidentally consumes the rest of the list.
export function useExposure(
  visibleIds: string,
  blocked: boolean,
  onRead: (ids: string[]) => void,
) {
  useEffect(() => {
    if (blocked || !visibleIds) return;
    let observer: IntersectionObserver | undefined;
    let cancelled = false;
    const start = () => {
      observer?.disconnect();
      if (document.visibilityState !== "visible" || cancelled) return;
      const top = Math.ceil(
        document.querySelector("nav")?.getBoundingClientRect().bottom || 0,
      );
      observer = new IntersectionObserver(
        (entries) => {
          if (
            cancelled ||
            document.hidden ||
            document.querySelector("dialog[open]")
          )
            return;
          const ids = entries
            .filter(
              (e) =>
                e.isIntersecting &&
                e.intersectionRect.height > 0 &&
                e.intersectionRect.width > 0,
            )
            .map((e) => e.target.id);
          if (ids.length) onRead(ids);
        },
        { rootMargin: "-" + top + "px 0px 0px 0px", threshold: [0, 0.001] },
      );
      document
        .querySelectorAll(".stream article.story")
        .forEach((el) => observer!.observe(el));
    };
    start();
    document.addEventListener("visibilitychange", start);
    window.addEventListener("resize", start);
    return () => {
      cancelled = true;
      observer?.disconnect();
      document.removeEventListener("visibilitychange", start);
      window.removeEventListener("resize", start);
    };
  }, [visibleIds, blocked, onRead]);
}
