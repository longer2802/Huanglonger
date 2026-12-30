import type { Settings } from "../store/app";

export interface Theme {
  bg: string;
  panel: string;
  line: string;
  text: string;
  sub: string;
  brand: string;
  up: string;
  down: string;
  sel: string;
  grid: string;
}

export function themeOf(s: Pick<Settings, "theme" | "colorMode">): Theme {
  const dark = s.theme === "dark";
  const tw = s.colorMode === "tw";
  const red = "#EF5350", green = "#26A69A";
  return {
    bg: dark ? "#0B1220" : "#FFFFFF",
    panel: dark ? "#111C2E" : "#F4F6FA",
    line: dark ? "#263447" : "#DCE2EA",
    text: dark ? "#E8EDF5" : "#0F172A",
    sub: dark ? "#94A3B8" : "#64748B",
    brand: "#38BDF8",
    up: tw ? red : green,
    down: tw ? green : red,
    sel: "#FBBF24",
    grid: dark ? "rgba(38,52,71,0.55)" : "rgba(220,226,234,0.8)",
  };
}
