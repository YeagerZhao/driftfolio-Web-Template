"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { motionMedia } from "./scene-layers";

export function SceneStage({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const stage = ref.current;
    const frame = stage?.parentElement;
    if (!stage || !frame) return;
    const media = window.matchMedia(motionMedia);
    let pending = 0;
    let previous = -1;
    const draw = () => {
      pending = 0;
      const progress = Math.min(1, Math.max(0, -frame.getBoundingClientRect().top / 500));
      if (progress === previous) return;
      previous = progress;
      stage.style.setProperty("--scene-progress", String(progress));
    };
    const schedule = () => { if (!pending) pending = requestAnimationFrame(draw); };
    const stop = () => {
      cancelAnimationFrame(pending);
      pending = 0;
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      window.removeEventListener("pageshow", schedule);
    };
    const sync = () => {
      stop();
      if (media.matches) {
        draw();
        window.addEventListener("scroll", schedule, { passive: true });
        window.addEventListener("resize", schedule);
        window.addEventListener("pageshow", schedule);
      } else {
        previous = -1;
        stage.style.removeProperty("--scene-progress");
      }
    };
    sync();
    media.addEventListener("change", sync);
    return () => { stop(); media.removeEventListener("change", sync); };
  }, []);
  return <div ref={ref} className="coast-scene-stage" aria-hidden="true">{children}</div>;
}
