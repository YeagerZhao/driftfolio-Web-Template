"use client";

import { createContext, useCallback, useContext, useLayoutEffect, useMemo, useState, type ReactNode } from "react";

const RESUME_KEY = "coast-navigation-locale";
export const phoneNavMedia = "(max-width:640px)";
type State = { menuOpen: boolean; languageFocus: string | null; openMenu(): void; closeMenu(): void; prepareLocaleChange(locale: "zh" | "en"): void; finishLocaleChange(): void };
const NavigationContext = createContext<State | null>(null);
function clearResume() { try { sessionStorage.removeItem(RESUME_KEY); } catch { /* Storage is optional; soft-navigation state still works. */ } }

/** Only navigation state crosses locale layouts; no content, search or page state. */
export function NavigationStateProvider({ children }: { children: ReactNode }) {
  const [menuOpen, setMenuOpen] = useState(false), [languageFocus, setLanguageFocus] = useState<string | null>(null);
  useLayoutEffect(() => {
    try {
      const raw = sessionStorage.getItem(RESUME_KEY); clearResume(); if (!raw) return;
      const resume = JSON.parse(raw) as { locale?: string; expires?: number };
      if ((resume.locale === "zh" || resume.locale === "en") && typeof resume.expires === "number" && resume.expires > Date.now() && resume.expires < Date.now() + 16_000 && location.pathname.startsWith(`/${resume.locale}`) && matchMedia(phoneNavMedia).matches) { setLanguageFocus(resume.locale); setMenuOpen(true); }
    } catch { clearResume(); }
  }, []);
  const openMenu = useCallback(() => setMenuOpen(true), []);
  const closeMenu = useCallback(() => { setMenuOpen(false); setLanguageFocus(null); clearResume(); }, []);
  const finishLocaleChange = useCallback(() => { setLanguageFocus(null); clearResume(); }, []);
  const prepareLocaleChange = useCallback((locale: "zh" | "en") => {
    if (!menuOpen || !matchMedia(phoneNavMedia).matches) return;
    setLanguageFocus(locale);
    // A locale root can hard-navigate. This short-lived marker restores only this open menu.
    try { sessionStorage.setItem(RESUME_KEY, JSON.stringify({ locale, expires: Date.now() + 15_000 })); } catch { /* No persistent state is required for normal soft navigation. */ }
  }, [menuOpen]);
  const value = useMemo(() => ({ menuOpen, languageFocus, openMenu, closeMenu, prepareLocaleChange, finishLocaleChange }), [menuOpen, languageFocus, openMenu, closeMenu, prepareLocaleChange, finishLocaleChange]);
  return <NavigationContext.Provider value={value}>{children}</NavigationContext.Provider>;
}

export function useNavigationState() { const state = useContext(NavigationContext); if (!state) throw new Error("NavigationStateProvider is required."); return state; }
