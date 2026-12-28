"use client";

import React, { createContext, useCallback, useContext, useEffect, useSyncExternalStore } from "react";

export type ThemePreference = "dark" | "light" | "system";
export type SurfaceTone = "obsidian" | "violet" | "paper";

export const SURFACE_TONES: { id: SurfaceTone; label: string; description: string }[] = [
  { id: "obsidian", label: "Obsidian Lime", description: "Void black, bone ink & acid lime" },
  { id: "violet", label: "Obsidian Violet", description: "Void black, bone ink & electric violet" },
  { id: "paper", label: "Paper", description: "High-contrast bone white & void ink" },
];

interface ThemeContextValue {
  theme: ThemePreference;
  resolvedTheme: "light" | "dark";
  surfaceTone: SurfaceTone;
  setTheme: (next: ThemePreference) => void;
  cycleTheme: () => void;
  setSurfaceTone: (next: SurfaceTone) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);
const SURFACE_KEY = "trackforge-obsidian-mode";
const listeners = new Set<() => void>();

function notifyListeners() {
  for (const l of listeners) l();
}

function subscribeTheme(callback: () => void) {
  listeners.add(callback);
  const onStorage = (e: StorageEvent) => {
    if (e.key === SURFACE_KEY) callback();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(callback);
    window.removeEventListener("storage", onStorage);
  };
}

function getSurfaceSnapshot(): SurfaceTone {
  try {
    const saved = localStorage.getItem(SURFACE_KEY);
    if (saved === "obsidian" || saved === "violet" || saved === "paper") return saved;
  } catch {
    // ignore
  }
  return "obsidian";
}

function getServerSurfaceSnapshot(): SurfaceTone {
  return "obsidian";
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const surfaceTone = useSyncExternalStore(
    subscribeTheme,
    getSurfaceSnapshot,
    getServerSurfaceSnapshot
  );

  const resolvedTheme: "light" | "dark" = surfaceTone === "paper" ? "light" : "dark";
  const theme: ThemePreference = resolvedTheme;

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", surfaceTone);
    document.documentElement.classList.toggle("dark", resolvedTheme === "dark");
    document.documentElement.style.colorScheme = resolvedTheme;
  }, [surfaceTone, resolvedTheme]);

  const setSurfaceTone = useCallback((next: SurfaceTone) => {
    try {
      localStorage.setItem(SURFACE_KEY, next);
    } catch {
      // ignore
    }
    notifyListeners();
  }, []);

  const setTheme = useCallback(
    (next: ThemePreference) => {
      setSurfaceTone(next === "light" ? "paper" : "obsidian");
    },
    [setSurfaceTone]
  );

  const cycleTheme = useCallback(() => {
    const order: SurfaceTone[] = ["obsidian", "violet", "paper"];
    const current = getSurfaceSnapshot();
    const next = order[(order.indexOf(current) + 1) % order.length];
    setSurfaceTone(next);
  }, [setSurfaceTone]);

  return (
    <ThemeContext.Provider
      value={{
        theme,
        resolvedTheme,
        surfaceTone,
        setTheme,
        cycleTheme,
        setSurfaceTone,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error("useTheme must be used inside ThemeProvider");
  return ctx;
}
