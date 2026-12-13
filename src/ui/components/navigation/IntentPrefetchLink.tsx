"use client";

import {
  useEffect,
  useRef,
  useState,
  type ComponentProps,
  type FocusEvent,
  type PointerEvent,
  type TouchEvent,
} from "react";
import { Link } from "@/i18n/navigation";

type IntentPrefetchLinkProps = Omit<ComponentProps<typeof Link>, "prefetch"> & {
  delayMs?: number;
};

export function IntentPrefetchLink({
  delayMs = 100,
  onFocus,
  onPointerEnter,
  onTouchStart,
  onPointerLeave,
  ...props
}: IntentPrefetchLinkProps) {
  const [active, setActive] = useState(false);
  const timerRef = useRef<number | null>(null);

  const armPrefetch = () => {
    if (active || timerRef.current) return;
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      setActive(true);
    }, delayMs);
  };

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, []);

  return (
    <Link
      {...props}
      prefetch={active ? undefined : false}
      onFocus={(event: FocusEvent<HTMLAnchorElement>) => {
        armPrefetch();
        onFocus?.(event);
      }}
      onPointerEnter={(event: PointerEvent<HTMLAnchorElement>) => {
        armPrefetch();
        onPointerEnter?.(event);
      }}
      onPointerLeave={(event) => {
        if (timerRef.current) { window.clearTimeout(timerRef.current); timerRef.current = null; }
        onPointerLeave?.(event);
      }}
      onTouchStart={(event: TouchEvent<HTMLAnchorElement>) => {
        armPrefetch();
        onTouchStart?.(event);
      }}
    />
  );
}
