"use client";
import { useEffect, type RefObject } from "react";

export function useModalFocus(open: boolean, ref: RefObject<HTMLElement | null>, close: () => void, getRestoreTarget?: () => HTMLElement | null) {
  useEffect(() => {
    if (!open || !ref.current) return;
    const container = ref.current;
    const previous = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const focusable = () => [...container.querySelectorAll<HTMLElement>('a[href],button:not(:disabled),[tabindex="0"]')].filter((element) => element.getClientRects().length > 0);
    (focusable()[0] || container).focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") { event.preventDefault(); close(); }
      if (event.key !== "Tab") return;
      const items = focusable();
      const first = items[0], last = items.at(-1);
      if (!first) { event.preventDefault(); container.focus(); return; }
      if (event.shiftKey && (document.activeElement === first || !container.contains(document.activeElement))) {
        event.preventDefault(); last?.focus();
      } else if (!event.shiftKey && (document.activeElement === last || !container.contains(document.activeElement))) {
        event.preventDefault(); first.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previousOverflow;
      const destination = getRestoreTarget?.() || previous;
      if (destination?.isConnected) destination.focus();
    };
  }, [open, ref, close, getRestoreTarget]);
}
