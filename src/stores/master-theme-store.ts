"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";

export type MasterPaletteId =
  | "deep-indigo-gold"
  | "aged-parchment"
  | "temple-obsidian"
  | "saffron-dawn";

export type MasterBorderStyle = "temple-ornament" | "hairline" | "none";
export type MasterFontStyle = "editorial-serif" | "modern-minimal";

export type MasterPaletteTokens = {
  id: MasterPaletteId;
  label: string;
  description: string;
  bgInner: string;
  bgOuter: string;
  textPrimary: string;
  accent: string;
  border: string;
};

export const MASTER_PALETTES: Record<MasterPaletteId, MasterPaletteTokens> = {
  "deep-indigo-gold": {
    id: "deep-indigo-gold",
    label: "Deep Indigo & Antique Gold",
    description: "GitaVerse signature luxury editorial palette.",
    bgInner: "#1A3359",
    bgOuter: "#05080F",
    textPrimary: "#F8F5EF",
    accent: "#F7D273",
    border: "rgba(200, 162, 75, 0.35)",
  },
  "aged-parchment": {
    id: "aged-parchment",
    label: "Aged Parchment",
    description: "Warm ivory manuscript tone with deep umber ink.",
    bgInner: "#F8F3E8",
    bgOuter: "#E8DEC8",
    textPrimary: "#231B12",
    accent: "#9C6E1F",
    border: "rgba(156, 110, 31, 0.38)",
  },
  "temple-obsidian": {
    id: "temple-obsidian",
    label: "Temple Obsidian",
    description: "Ultra-minimal midnight charcoal with champagne gold.",
    bgInner: "#161B26",
    bgOuter: "#06070A",
    textPrimary: "#F3F1EC",
    accent: "#E6C67A",
    border: "rgba(230, 198, 122, 0.28)",
  },
  "saffron-dawn": {
    id: "saffron-dawn",
    label: "Saffron Dawn",
    description: "Midnight slate illuminated with warm sacred saffron.",
    bgInner: "#261E2E",
    bgOuter: "#0C0912",
    textPrimary: "#FAF6EE",
    accent: "#E89B3C",
    border: "rgba(232, 155, 60, 0.35)",
  },
};

type MasterThemeState = {
  paletteId: MasterPaletteId;
  fontStyle: MasterFontStyle;
  borderStyle: MasterBorderStyle;
  watermarkHandle: string;
  setPaletteId: (paletteId: MasterPaletteId) => void;
  setFontStyle: (fontStyle: MasterFontStyle) => void;
  setBorderStyle: (borderStyle: MasterBorderStyle) => void;
  setWatermarkHandle: (watermarkHandle: string) => void;
};

export const useMasterThemeStore = create<MasterThemeState>()(
  persist(
    (set) => ({
      paletteId: "deep-indigo-gold",
      fontStyle: "editorial-serif",
      borderStyle: "temple-ornament",
      watermarkHandle: "@gitaverse.studio",
      setPaletteId: (paletteId) => set({ paletteId }),
      setFontStyle: (fontStyle) => set({ fontStyle }),
      setBorderStyle: (borderStyle) => set({ borderStyle }),
      setWatermarkHandle: (watermarkHandle) => set({ watermarkHandle }),
    }),
    { name: "gitaverse-master-theme" },
  ),
);
