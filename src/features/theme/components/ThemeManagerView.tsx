"use client";

import { useShellStore } from "@/stores/shell-store";
import {
  MASTER_PALETTES,
  useMasterThemeStore,
  type MasterBorderStyle,
  type MasterFontStyle,
  type MasterPaletteId,
} from "@/stores/master-theme-store";
import { THEME_OPTIONS } from "@/constants/theme";
import { SectionCard } from "@/components/shared/SectionCard";
import { ThemeOptionCard } from "@/features/theme/components/ThemeOptionCard";
import { ThemeLivePreview } from "@/features/theme/components/ThemeLivePreview";
import { ThemeTokenReference } from "@/features/theme/components/ThemeTokenReference";

export function ThemeManagerView() {
  const theme = useShellStore((s) => s.theme);
  const setTheme = useShellStore((s) => s.setTheme);

  const paletteId = useMasterThemeStore((s) => s.paletteId);
  const fontStyle = useMasterThemeStore((s) => s.fontStyle);
  const borderStyle = useMasterThemeStore((s) => s.borderStyle);
  const watermarkHandle = useMasterThemeStore((s) => s.watermarkHandle);
  const setPaletteId = useMasterThemeStore((s) => s.setPaletteId);
  const setFontStyle = useMasterThemeStore((s) => s.setFontStyle);
  const setBorderStyle = useMasterThemeStore((s) => s.setBorderStyle);
  const setWatermarkHandle = useMasterThemeStore((s) => s.setWatermarkHandle);

  const activePalette = MASTER_PALETTES[paletteId];

  return (
    <div className="flex flex-col gap-5">
      <SectionCard
        title="Master Visual Theme System (GDCE)"
        description="Define your global content palette, typography pairing, border ornament, and watermark once — applied automatically across Visual Studio previews and PNG exports."
      >
        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {(Object.keys(MASTER_PALETTES) as MasterPaletteId[]).map((id) => {
              const p = MASTER_PALETTES[id];
              const selected = id === paletteId;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setPaletteId(id)}
                  className={`flex flex-col gap-2 rounded-control border p-4 text-left transition-colors duration-fast ${
                    selected
                      ? "border-primary bg-primary-muted/40"
                      : "border-border bg-background hover:bg-muted"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-foreground">{p.label}</span>
                    <div className="flex items-center gap-1.5">
                      <span
                        className="h-4 w-4 rounded-full border border-border"
                        style={{ backgroundColor: p.bgInner }}
                      />
                      <span
                        className="h-4 w-4 rounded-full border border-border"
                        style={{ backgroundColor: p.accent }}
                      />
                    </div>
                  </div>
                  <span className="text-caption text-foreground-secondary">{p.description}</span>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <label className="flex flex-col gap-1.5">
              <span className="text-caption font-medium text-foreground-secondary">
                Typography System
              </span>
              <select
                value={fontStyle}
                onChange={(e) => setFontStyle(e.target.value as MasterFontStyle)}
                className="rounded-control border border-border bg-background px-3 py-2 text-caption text-foreground"
              >
                <option value="editorial-serif">Luxury Serif (Cormorant + Outfit)</option>
                <option value="modern-minimal">Modern Minimal Sans</option>
              </select>
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="text-caption font-medium text-foreground-secondary">
                Frame Border Style
              </span>
              <select
                value={borderStyle}
                onChange={(e) => setBorderStyle(e.target.value as MasterBorderStyle)}
                className="rounded-control border border-border bg-background px-3 py-2 text-caption text-foreground"
              >
                <option value="temple-ornament">Temple Ornament (Double Gold)</option>
                <option value="hairline">Minimal Hairline</option>
                <option value="none">Borderless</option>
              </select>
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="text-caption font-medium text-foreground-secondary">
                Brand Watermark Handle
              </span>
              <input
                type="text"
                value={watermarkHandle}
                onChange={(e) => setWatermarkHandle(e.target.value)}
                placeholder="@gitaverse.studio"
                className="rounded-control border border-border bg-background px-3 py-2 text-caption text-foreground"
              />
            </label>
          </div>

          <div
            className="rounded-panel border p-5"
            style={{
              background: `radial-gradient(circle at 50% 35%, ${activePalette.bgInner}, ${activePalette.bgOuter})`,
              borderColor: activePalette.border,
              color: activePalette.textPrimary,
            }}
          >
            <p className="text-small uppercase tracking-widest" style={{ color: activePalette.accent }}>
              Bhagavad Gita 2.47 · Master Theme Preview
            </p>
            <p
              className={`mt-2 text-xl font-semibold ${
                fontStyle === "editorial-serif" ? "font-display" : "font-sans"
              }`}
            >
              You have a right to the work — never to the fruit.
            </p>
            <p className="mt-3 text-small opacity-75" style={{ color: activePalette.accent }}>
              GitaVerse Studio · {watermarkHandle || "@gitaverse.studio"}
            </p>
          </div>
        </div>
      </SectionCard>

      <SectionCard
        title="Studio Shell Appearance"
        description="Choose how GitaVerse workspace chrome looks. Dark is the default studio experience; Light is available in early preview."
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {THEME_OPTIONS.map((option) => (
            <ThemeOptionCard
              key={option.id}
              option={option}
              active={theme === option.id}
              onSelect={setTheme}
            />
          ))}
        </div>
      </SectionCard>

      <SectionCard
        title="Live Preview"
        description="These are real GitaVerse components, rendered live under the theme you selected above."
      >
        <ThemeLivePreview />
      </SectionCard>

      <SectionCard
        title="Design Tokens"
        description="The semantic color tokens currently in effect. See docs/18_DESIGN_TOKENS.md for the full reference."
      >
        <ThemeTokenReference />
      </SectionCard>
    </div>
  );
}
