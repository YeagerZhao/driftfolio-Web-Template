"use client";

import { useContentAvailability } from "./ContentLanguages";
import { useTransition } from "react";
import { usePathname, useRouter } from "@/i18n/navigation";
import { useLocale } from "next-intl";

export function LanguageSwitcher({ onBeforeChange }: { onBeforeChange?: (locale: "zh" | "en") => void } = {}) {
  const locale = useLocale();
  const availability = useContentAvailability();
  const availableLocales = availability?.locales || null;
  const router = useRouter();
  const pathname = usePathname();
  const [isPending, startTransition] = useTransition();
  const nextLocale = locale === "zh" ? "en" : "zh";
  const unavailable = Boolean(availableLocales && !availableLocales.includes(nextLocale));

  const changeLocale = (nextLocale: "zh" | "en") => {
    if (nextLocale === locale || isPending || Boolean(availableLocales && !availableLocales.includes(nextLocale))) return;
    onBeforeChange?.(nextLocale);
    startTransition(() => {
      const translation = availability?.translations.find(item => item.locale === nextLocale);
      const segments = pathname.split("/");
      if (translation && segments.length >= 3) segments[segments.length - 1] = translation.slug;
      // Translations have their own heading ids; keep query state without a stale fragment.
      router.replace(`${segments.join("/")}${window.location.search}`, { locale: nextLocale });
    });
  };

  return (
    <button
      type="button"
      className="language-switcher language-button"
      data-language-toggle
      aria-label={unavailable ? (locale === "zh" ? "英文译文尚未发布" : "Chinese translation not published") : (locale === "zh" ? "切换到英文" : "Switch to Chinese")}
      aria-busy={isPending}
      disabled={isPending || unavailable}
      title={unavailable ? (locale === "zh" ? "译文尚未发布" : "Translation not published") : undefined}
      onClick={() => changeLocale(nextLocale)}
    >
      <span>{locale === "zh" ? "中" : "EN"}</span>
      <span className="language-divider" aria-hidden="true">/</span>
      <span>{locale === "zh" ? "EN" : "中"}</span>
    </button>
  );
}
