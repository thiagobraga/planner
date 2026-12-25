import { useEffect } from "react";

export function useReveal() {
  useEffect(() => {
    if (typeof window.IntersectionObserver !== "function" || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const io = new IntersectionObserver(
      (entries) => {
        for (const { isIntersecting, target } of entries) {
          if (!isIntersecting) continue;
          target.classList.add("in");
          io.unobserve(target);
        }
      },
      { threshold: 0.12 }
    );
    document.querySelectorAll(".reveal").forEach((el) => {
      if (el.getBoundingClientRect().top > window.innerHeight) el.classList.add("reveal-ready");
      io.observe(el);
    });
    return () => io.disconnect();
  }, []);
}
