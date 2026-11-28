"use client";

import { useLayoutEffect, useState } from "react";

export type Theme = "dark" | "light";

export const THEME_STORAGE_KEY = "flashbid-theme";

function systemTheme(): Theme {
  if (typeof window === "undefined") return "dark";
  return window.matchMedia("(prefers-color-scheme: light)").matches
    ? "light"
    : "dark";
}

export function readTheme(): Theme {
  if (typeof window === "undefined") return "dark";
  try {
    const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (stored === "dark" || stored === "light") return stored;
  } catch {
    // Storage can be unavailable in private browsing; system preference still works.
  }
  return systemTheme();
}

export function applyTheme(theme: Theme, persist = true): void {
  if (typeof document === "undefined") return;
  document.documentElement.dataset.theme = theme;
  if (persist) {
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Non-fatal: the document still switches for this session.
    }
  }
}

/** React state mirrors the document theme set by the pre-hydration script. */
export function useTheme() {
  const [theme, setTheme] = useState<Theme>(() => readTheme());

  // useLayoutEffect reapplies the theme before paint, including after React's
  // dev-only Strict Mode remount clears attributes set by the inline script.
  useLayoutEffect(() => {
    const initial = readTheme();
    applyTheme(initial, false);
    setTheme(initial);

    const media = window.matchMedia("(prefers-color-scheme: light)");
    const onChange = (event: MediaQueryListEvent) => {
      try {
        if (window.localStorage.getItem(THEME_STORAGE_KEY)) return;
      } catch {
        // Treat unavailable storage as "no explicit preference".
      }
      const next: Theme = event.matches ? "light" : "dark";
      applyTheme(next, false);
      setTheme(next);
    };
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, []);

  function toggle() {
    const next: Theme = theme === "dark" ? "light" : "dark";
    applyTheme(next);
    setTheme(next);
  }

  return { theme, toggle };
}
