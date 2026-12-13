"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import Image from "next/image";
import { useLocale, useTranslations } from "next-intl";
import { Link, usePathname } from "@/i18n/navigation";
import { navItems, siteConfig } from "@/lib/constants";
import { Icon } from "../icons/Icon";
import { LanguageSwitcher } from "./LanguageSwitcher";
import { useModalFocus } from "@/ui/hooks/useModalFocus";
import { phoneNavMedia, useNavigationState } from "./NavigationStateProvider";

type NavState = { mobile: boolean; scrolled: boolean; glass: boolean; surface: "sea" | "moon" | "paper" };

export function SiteNav() {
  const t = useTranslations("nav"), locale = useLocale(), pathname = usePathname();
  const baseScene = pathname === "/" ? "sea" : pathname === "/about" ? "moon" : "paper";
  const [state, setState] = useState<NavState>({ mobile: false, scrolled: false, glass: false, surface: baseScene });
  const { menuOpen, languageFocus, openMenu, closeMenu, prepareLocaleChange, finishLocaleChange } = useNavigationState();
  const menuRef = useRef<HTMLDialogElement>(null), triggerRef = useRef<HTMLButtonElement>(null);
  const languageRef = useRef<HTMLDivElement>(null), languageHome = useRef<HTMLDivElement>(null), languageSlot = useRef<HTMLDivElement>(null);
  const previousPath = useRef(pathname);
  const getTrigger = useCallback(() => matchMedia(phoneNavMedia).matches ? triggerRef.current : document.querySelector<HTMLElement>(".coast-desktop-nav a[aria-current=page]"), []);
  useModalFocus(menuOpen, menuRef, closeMenu, getTrigger);

  useLayoutEffect(() => {
    const mobileQuery = matchMedia(phoneNavMedia);
    const selector = `[data-scene-hero="${baseScene}"]`;
    let hero = baseScene === "paper" ? null : document.querySelector<HTMLElement>(selector);
    const sync = () => {
      const y = Math.max(0, window.scrollY), mobile = mobileQuery.matches;
      const rect = hero?.getBoundingClientRect();
      // A streamed or unstyled Hero can temporarily measure zero. At page top
      // use the route's scene colour, never mistake an unready Hero for paper.
      const surface = baseScene !== "paper" && (y <= 4 || !rect || rect.height <= 0 || rect.bottom > 100) ? baseScene : "paper";
      const next: NavState = { mobile, scrolled: y > 36, glass: mobile && y > 4, surface };
      setState(previous => Object.keys(next).every(key => previous[key as keyof NavState] === next[key as keyof NavState]) ? previous : next);
    };
    const resizeObserver = new ResizeObserver(sync);
    const pendingHero = new MutationObserver(() => {
      hero = document.querySelector<HTMLElement>(selector);
      if (hero) { pendingHero.disconnect(); resizeObserver.observe(hero); sync(); }
    });
    if (hero) resizeObserver.observe(hero);
    else if (baseScene !== "paper") pendingHero.observe(document.body, { childList: true, subtree: true });
    sync();
    window.addEventListener("scroll", sync, { passive: true }); window.addEventListener("resize", sync);
    window.addEventListener("pageshow", sync); document.addEventListener("visibilitychange", sync);
    mobileQuery.addEventListener("change", sync);
    return () => {
      resizeObserver.disconnect(); pendingHero.disconnect();
      window.removeEventListener("scroll", sync); window.removeEventListener("resize", sync);
      window.removeEventListener("pageshow", sync); document.removeEventListener("visibilitychange", sync);
      mobileQuery.removeEventListener("change", sync);
    };
  }, [baseScene, pathname]);

  // Move the single existing language DOM group; never clone another switcher.
  useLayoutEffect(() => {
    const group = languageRef.current, destination = state.mobile ? languageSlot.current : languageHome.current;
    if (!group || !destination || group.parentElement === destination) return;
    const focus = document.activeElement instanceof HTMLElement && group.contains(document.activeElement) ? document.activeElement : null;
    destination.append(group); focus?.focus({ preventScroll: true });
  }, [state.mobile]);
  useLayoutEffect(() => () => {
    const group = languageRef.current, home = languageHome.current;
    if (group && home && group.parentElement !== home) home.append(group);
  }, []);
  useLayoutEffect(() => {
    const dialog = menuRef.current;
    if (!dialog) return;
    if (menuOpen && !dialog.open) dialog.showModal();
    else if (!menuOpen && dialog.open) dialog.close();
  }, [menuOpen]);
  useEffect(() => {
    if (previousPath.current === pathname) return;
    previousPath.current = pathname;
    // A translated article may have a different slug; that is still a locale switch.
    if (!languageFocus) closeMenu();
  }, [pathname, languageFocus, closeMenu]);
  useEffect(() => { if (!matchMedia(phoneNavMedia).matches) closeMenu(); }, [state.mobile, closeMenu]);
  useEffect(() => {
    if (!menuOpen || languageFocus !== locale) return;
    languageSlot.current?.querySelector<HTMLElement>('button[data-language-toggle]')?.focus({ preventScroll: true });
    finishLocaleChange();
  }, [menuOpen, languageFocus, locale, finishLocaleChange]);

  const active = (href: string) => href === "/" ? pathname === "/" : pathname.startsWith(href);
  const hiddenSides = !state.mobile && state.scrolled;
  return <>
    <header className={`coast-nav${state.scrolled ? " is-scrolled" : ""}${state.glass ? " is-glass" : ""}`} data-surface={state.surface} data-mobile-nav={state.mobile ? (state.glass ? "glass" : "top") : undefined}>
      <Link href="/" className="coast-brand" aria-label={siteConfig.name + (locale === "zh" ? " 首页" : " home")} inert={hiddenSides} aria-hidden={hiddenSides || undefined}>
        <Image src="/icon.svg" width={128} height={128} alt="" unoptimized className="coast-brand-mark" />{siteConfig.name}
      </Link>
      <nav className="coast-desktop-nav" aria-label={locale === "zh" ? "主导航" : "Main navigation"} inert={state.mobile}>
        {navItems.map(item => <Link key={item.key} href={item.href} aria-current={active(item.href) ? "page" : undefined}>{t(item.key)}</Link>)}
      </nav>
      <div className="coast-nav-actions" inert={hiddenSides} aria-hidden={hiddenSides || undefined}>
        <div ref={languageHome} className="coast-language-home"><div ref={languageRef} className="coast-nav-language"><LanguageSwitcher onBeforeChange={prepareLocaleChange} /></div></div>
        <button ref={triggerRef} type="button" className="coast-menu-button" aria-haspopup="dialog" aria-controls="mobile-site-menu" aria-expanded={menuOpen} aria-label={locale === "zh" ? "打开菜单" : "Open menu"} onClick={openMenu}><Icon name="menu" size={22} /></button>
      </div>
    </header>
    <dialog id="mobile-site-menu" ref={menuRef} className="coast-menu" aria-label={locale === "zh" ? "网站导航" : "Site navigation"} onClose={closeMenu} onCancel={closeMenu} onClick={event => {
      if (event.target !== event.currentTarget) return;
      const box = event.currentTarget.getBoundingClientRect();
      if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) closeMenu();
    }}>
      <div className="coast-menu-heading"><span>{siteConfig.name}</span><button type="button" onClick={closeMenu} aria-label={locale === "zh" ? "关闭菜单" : "Close menu"}><Icon name="x" size={24} /></button></div>
      <nav aria-label={locale === "zh" ? "手机导航" : "Mobile navigation"}>{navItems.map(item => <Link key={item.key} href={item.href} onClick={closeMenu} aria-current={active(item.href) ? "page" : undefined}>{t(item.key)}</Link>)}</nav>
      <div className="coast-menu-language"><span>{locale === "zh" ? "语言" : "Language"}</span><div ref={languageSlot} /></div>
    </dialog>
  </>;
}
