"use client";

import { useMemo, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  ImagePlus,
  LoaderCircle,
  Mic,
  Sparkles,
} from "lucide-react";
import { apiPost, ApiError } from "@/lib/api/client";
import { useAssetStore } from "@/features/media/store/use-asset-store";
import { useContentStore } from "@/features/content/store/use-content-store";
import { MASTER_PALETTES, useMasterThemeStore } from "@/stores/master-theme-store";
import type { ContentItem } from "@/types/content";
import type { ContentOutput } from "@/types/content-output";
import type { VerseCitation } from "@/types/knowledge";

type VisualPreviewStudioProps = {
  item: ContentItem;
  output: ContentOutput;
  citation: VerseCitation | null;
};

type FrameView = {
  badge: string;
  headline: string;
  body: string;
  cta?: string;
  showSanskrit: boolean;
};

export function VisualPreviewStudio({ item, output, citation }: VisualPreviewStudioProps) {
  const assets = useAssetStore((s) => s.assets);
  const generateVisualAsset = useAssetStore((s) => s.generateVisualAsset);
  const updateContentItem = useContentStore((s) => s.updateContentItem);
  const refreshContent = useContentStore((s) => s.refresh);
  const paletteId = useMasterThemeStore((s) => s.paletteId);
  const fontStyle = useMasterThemeStore((s) => s.fontStyle);
  const borderStyle = useMasterThemeStore((s) => s.borderStyle);
  const watermarkHandle = useMasterThemeStore((s) => s.watermarkHandle);
  const activePalette = MASTER_PALETTES[paletteId];

  const [frameIndex, setFrameIndex] = useState(0);
  const [overlayOpacity, setOverlayOpacity] = useState(0.58);
  const [showSanskrit, setShowSanskrit] = useState(true);
  const [showWatermark, setShowWatermark] = useState(true);
  const [generatingBg, setGeneratingBg] = useState(false);
  const [exportingPng, setExportingPng] = useState(false);
  const [voice, setVoice] = useState<"charon" | "achernar" | "kore" | "aoede">("charon");
  const [generatingVoiceover, setGeneratingVoiceover] = useState(false);
  const [localVoiceoverUrl, setLocalVoiceoverUrl] = useState<string | undefined>(item.voiceoverUrl);
  const [notice, setNotice] = useState<string | null>(null);

  const visualAssets = useMemo(
    () => assets.filter((a) => !a.status || a.status === "active").filter((a) => Boolean(a.previewUrl)),
    [assets],
  );

  const activeBgUrl = item.visualUrl || "";
  const refLabel = citation?.label || `Bhagavad Gita ${item.reference.chapter}.${item.reference.verseLabel}`;
  const sanskritText = citation?.sanskrit || item.shloka || "";

  const frames = useMemo<FrameView[]>(() => {
    if (output.format === "carousel") {
      return output.slides.map((slide, idx) => ({
        badge: `${refLabel} · Slide ${idx + 1}/${output.slides.length}`,
        headline: slide.headline,
        body: slide.body,
        cta: slide.cta,
        showSanskrit: idx === 0,
      }));
    }
    if (output.format === "reel") {
      return output.scenes.map((scene, idx) => ({
        badge: `${refLabel} · Scene ${idx + 1}/${output.scenes.length}`,
        headline: idx === 0 ? output.hook : scene.onScreenText,
        body: scene.voiceover,
        cta: idx === output.scenes.length - 1 ? output.cta : undefined,
        showSanskrit: idx === 0,
      }));
    }
    return [
      {
        badge: refLabel,
        headline: output.headline,
        body: output.body,
        cta: output.cta,
        showSanskrit: true,
      },
    ];
  }, [output, refLabel]);

  const safeIndex = Math.min(frameIndex, Math.max(0, frames.length - 1));
  const currentFrame = frames[safeIndex];

  const isReel = item.format === "reel";
  const aspectClass = isReel ? "aspect-[9/16] max-w-[300px]" : item.format === "carousel" ? "aspect-[4/5] max-w-[360px]" : "aspect-square max-w-[360px]";

  async function handleSelectBackground(url: string, assetId?: string) {
    setNotice(null);
    await updateContentItem(item.id, {
      visualUrl: url,
      visualAssetId: assetId,
    });
  }

  async function handleGenerateBackground() {
    if (generatingBg) return;
    setGeneratingBg(true);
    setNotice(null);
    try {
      const prompt = `Sacred meditative backdrop for ${refLabel}: ${item.keyLearning || item.title}`;
      const res = await generateVisualAsset({
        name: `BG ${item.reference.chapter}.${item.reference.verseLabel} Visual`,
        prompt,
        aspectRatio: isReel ? "9:16" : "4:5",
        tags: [`bg-${item.reference.chapter}-${item.reference.verseLabel}`],
      });
      await updateContentItem(item.id, {
        visualUrl: res.asset.previewUrl,
        visualAssetId: res.asset.id,
      });
      setNotice(
        res.source === "gemini"
          ? `Generated AI visual (${res.modelUsed ?? "Gemini"}) — Designer Prompt: "${res.artDirectedPrompt ?? ""}"`
          : `Attached editorial backdrop (${res.fallbackReason ?? "ready"}) — Designer Prompt: "${res.artDirectedPrompt ?? ""}"`,
      );
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Could not generate background.");
    } finally {
      setGeneratingBg(false);
    }
  }

  async function handleGenerateVoiceover() {
    if (generatingVoiceover) return;
    setGeneratingVoiceover(true);
    setNotice(null);
    try {
      const res = await apiPost<{ item: ContentItem; voiceoverUrl: string }>(
        `/api/content/${item.id}/voiceover`,
        { voice },
      );
      setLocalVoiceoverUrl(res.voiceoverUrl);
      await refreshContent();
      setNotice("Generated AI voiceover audio with Gemini 3.8 TTS.");
    } catch (error) {
      setNotice(
        error instanceof ApiError
          ? error.message
          : error instanceof Error
            ? error.message
            : "Could not generate voiceover.",
      );
    } finally {
      setGeneratingVoiceover(false);
    }
  }

  async function handleDownloadPng() {
    if (!currentFrame || exportingPng) return;
    setExportingPng(true);
    try {
      const width = 1080;
      const height = isReel ? 1920 : item.format === "carousel" ? 1350 : 1080;
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      // Base Master Theme gradient
      const grad = ctx.createRadialGradient(width / 2, height * 0.42, 60, width / 2, height * 0.5, width);
      grad.addColorStop(0, activePalette.bgInner);
      grad.addColorStop(1, activePalette.bgOuter);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, height);

      // Draw attached visual if present
      if (activeBgUrl) {
        try {
          const img = await loadImage(activeBgUrl);
          const scale = Math.max(width / img.width, height / img.height);
          const dw = img.width * scale;
          const dh = img.height * scale;
          ctx.drawImage(img, (width - dw) / 2, (height - dh) / 2, dw, dh);
        } catch {
          // Keep gradient fallback
        }
      }

      // Overlay scrim (dark scrim for dark palettes, light wash for parchment)
      const isLightPalette = paletteId === "aged-parchment";
      ctx.fillStyle = isLightPalette
        ? `rgba(245, 239, 226, ${Math.min(0.85, overlayOpacity)})`
        : `rgba(10, 17, 31, ${overlayOpacity})`;
      ctx.fillRect(0, 0, width, height);

      // Editorial border
      if (borderStyle !== "none") {
        ctx.strokeStyle = activePalette.border;
        ctx.lineWidth = borderStyle === "temple-ornament" ? 2 : 1;
        ctx.strokeRect(36, 36, width - 72, height - 72);
        if (borderStyle === "temple-ornament") {
          ctx.strokeRect(48, 48, width - 96, height - 96);
        }
      }

      const headlineFont = fontStyle === "editorial-serif" ? "Georgia, serif" : "Inter, sans-serif";

      // Badge
      ctx.fillStyle = activePalette.accent;
      ctx.font = "600 24px Inter, sans-serif";
      ctx.fillText(currentFrame.badge.toUpperCase(), 88, 128);

      // Headline
      ctx.fillStyle = activePalette.textPrimary;
      ctx.font = `600 60px ${headlineFont}`;
      let cursorY = drawWrappedText(ctx, currentFrame.headline, 88, 220, width - 176, 74, 4);

      // Sanskrit quote
      if (showSanskrit && currentFrame.showSanskrit && sanskritText) {
        cursorY += 36;
        ctx.fillStyle = activePalette.accent;
        ctx.font = "500 34px Georgia, serif";
        cursorY = drawWrappedText(ctx, sanskritText.replace(/\s+/g, " "), 112, cursorY, width - 200, 48, 4);
      }

      // Body copy
      cursorY += 40;
      ctx.fillStyle = activePalette.textPrimary;
      ctx.font = "400 32px Inter, sans-serif";
      cursorY = drawWrappedText(ctx, currentFrame.body, 88, cursorY, width - 176, 48, 8);

      // CTA
      if (currentFrame.cta) {
        ctx.fillStyle = activePalette.accent;
        ctx.font = "500 26px Inter, sans-serif";
        drawWrappedText(ctx, currentFrame.cta, 88, height - 180, width - 176, 36, 2);
      }

      // Watermark
      if (showWatermark) {
        ctx.fillStyle = activePalette.accent;
        ctx.font = "500 22px Inter, sans-serif";
        ctx.fillText("GITAVERSE STUDIO", 88, height - 76);
        ctx.fillText(watermarkHandle || "@gitaverse.studio", width - 310, height - 76);
      }

      const dataUrl = canvas.toDataURL("image/png");
      const link = document.createElement("a");
      link.href = dataUrl;
      link.download = `gitaverse-bg-${item.reference.chapter}-${item.reference.verseLabel}-${item.format}-frame-${safeIndex + 1}.png`;
      link.click();
    } finally {
      setExportingPng(false);
    }
  }

  return (
    <section className="flex flex-col gap-4 rounded-panel border border-border bg-surface p-4 md:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-caption font-medium text-gold">Visual Studio & Online Export</p>
          <h2 className="mt-0.5 font-display text-h3 text-foreground">
            Live Canvas Preview & Production Files
          </h2>
          <p className="mt-1 text-caption text-foreground-secondary">
            Customize the visual backdrop, export 1080px PNGs, or download standalone GDCE layered
            HTML/Markdown/JSON files directly.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={exportingPng}
            onClick={() => void handleDownloadPng()}
            className="inline-flex items-center gap-1.5 rounded-control bg-primary px-3.5 py-2 text-caption font-medium text-foreground-on-primary transition-colors duration-fast hover:bg-primary-hover disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" />
            {exportingPng ? "Rendering PNG…" : "Export PNG (1080px)"}
          </button>
          <a
            href={`/api/content/${item.id}/export?format=html`}
            className="inline-flex items-center gap-1.5 rounded-control border border-border bg-background px-3 py-2 text-caption font-medium text-foreground-secondary hover:bg-muted hover:text-foreground"
          >
            <Download className="h-3.5 w-3.5" />
            HTML
          </a>
          <a
            href={`/api/content/${item.id}/export?format=html&download=0`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 rounded-control border border-border bg-background px-3 py-2 text-caption font-medium text-foreground-secondary hover:bg-muted hover:text-foreground"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            Open Online
          </a>
          <a
            href={`/api/content/${item.id}/export?format=md`}
            className="inline-flex items-center gap-1.5 rounded-control border border-border bg-background px-3 py-2 text-caption font-medium text-foreground-secondary hover:bg-muted hover:text-foreground"
          >
            MD
          </a>
          <a
            href={`/api/content/${item.id}/export?format=json`}
            className="inline-flex items-center gap-1.5 rounded-control border border-border bg-background px-3 py-2 text-caption font-medium text-foreground-secondary hover:bg-muted hover:text-foreground"
          >
            JSON
          </a>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[auto_minmax(0,1fr)]">
        {/* Live Framed Canvas */}
        <div className="flex flex-col items-center gap-3">
          <div
            className={`relative w-full overflow-hidden rounded-panel border p-6 shadow-xl flex flex-col justify-between ${aspectClass}`}
            style={{
              background: `radial-gradient(circle at 50% 40%, ${activePalette.bgInner}, ${activePalette.bgOuter})`,
              borderColor: activePalette.border,
              color: activePalette.textPrimary,
            }}
          >
            {activeBgUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={activeBgUrl}
                alt="Background visual"
                className="pointer-events-none absolute inset-0 h-full w-full object-cover"
              />
            ) : null}
            <div
              className="pointer-events-none absolute inset-0"
              style={{
                background:
                  paletteId === "aged-parchment"
                    ? `linear-gradient(180deg, rgba(245,239,226,${overlayOpacity}) 0%, rgba(232,222,200,${Math.min(0.95, overlayOpacity + 0.15)}) 100%)`
                    : `linear-gradient(180deg, rgba(10,17,31,${overlayOpacity}) 0%, rgba(5,8,15,${Math.min(0.95, overlayOpacity + 0.2)}) 100%)`,
              }}
            />
            {borderStyle !== "none" ? (
              <div
                className="pointer-events-none absolute inset-2.5 rounded-control border"
                style={{ borderColor: activePalette.border }}
              />
            ) : null}

            <div className="relative z-10 flex flex-col gap-3">
              <span
                className="w-fit rounded-full border px-2.5 py-0.5 text-[10px] font-medium uppercase tracking-widest"
                style={{
                  borderColor: activePalette.border,
                  color: activePalette.accent,
                  backgroundColor: paletteId === "aged-parchment" ? "rgba(248,243,232,0.75)" : "rgba(10,17,31,0.7)",
                }}
              >
                {currentFrame?.badge}
              </span>
              <h3
                className={`text-xl font-semibold leading-snug ${
                  fontStyle === "editorial-serif" ? "font-display" : "font-sans"
                }`}
                style={{ color: activePalette.textPrimary }}
              >
                {currentFrame?.headline}
              </h3>
              {showSanskrit && currentFrame?.showSanskrit && sanskritText ? (
                <blockquote
                  className="border-l-2 pl-3 font-display text-xs leading-relaxed"
                  style={{ borderColor: activePalette.accent, color: activePalette.accent }}
                >
                  {sanskritText}
                </blockquote>
              ) : null}
              <p className="line-clamp-6 text-xs leading-relaxed opacity-90">
                {currentFrame?.body}
              </p>
              {currentFrame?.cta ? (
                <p
                  className="border-t pt-2 text-[11px] font-medium"
                  style={{ borderColor: activePalette.border, color: activePalette.accent }}
                >
                  {currentFrame.cta}
                </p>
              ) : null}
            </div>

            {showWatermark ? (
              <div
                className="relative z-10 flex items-center justify-between pt-2 text-[9px] uppercase tracking-widest opacity-80"
                style={{ color: activePalette.accent }}
              >
                <span>GitaVerse Studio</span>
                <span>{watermarkHandle || "@gitaverse.studio"}</span>
              </div>
            ) : null}
          </div>

          {frames.length > 1 ? (
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setFrameIndex((i) => Math.max(0, i - 1))}
                disabled={safeIndex === 0}
                className="rounded-control border border-border p-1.5 text-foreground-secondary hover:bg-muted disabled:opacity-40"
                aria-label="Previous frame"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <span className="text-caption text-foreground-secondary">
                Frame {safeIndex + 1} of {frames.length}
              </span>
              <button
                type="button"
                onClick={() => setFrameIndex((i) => Math.min(frames.length - 1, i + 1))}
                disabled={safeIndex >= frames.length - 1}
                className="rounded-control border border-border p-1.5 text-foreground-secondary hover:bg-muted disabled:opacity-40"
                aria-label="Next frame"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          ) : null}
        </div>

        {/* Customization Controls (GDCE) */}
        <div className="flex flex-col gap-4 rounded-control border border-border bg-background p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-caption font-semibold uppercase tracking-wider text-foreground-secondary">
              Background & Layer Controls
            </h3>
            <button
              type="button"
              disabled={generatingBg}
              onClick={() => void handleGenerateBackground()}
              className="inline-flex items-center gap-1.5 rounded-control border border-primary-muted bg-primary-muted/40 px-3 py-1.5 text-small font-medium text-gold hover:bg-primary-muted disabled:opacity-50"
            >
              {generatingBg ? (
                <LoaderCircle className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Sparkles className="h-3.5 w-3.5" />
              )}
              {generatingBg ? "Generating…" : "Generate AI Visual"}
            </button>
          </div>

          {notice ? <p className="text-caption text-foreground-secondary">{notice}</p> : null}

          <label className="flex flex-col gap-1.5">
            <span className="text-caption text-foreground-secondary">
              Overlay Scrim Opacity ({Math.round(overlayOpacity * 100)}%)
            </span>
            <input
              type="range"
              min={0.2}
              max={0.9}
              step={0.05}
              value={overlayOpacity}
              onChange={(e) => setOverlayOpacity(Number(e.target.value))}
              className="accent-primary"
            />
          </label>

          <div className="flex flex-wrap gap-4 text-caption text-foreground">
            <label className="inline-flex items-center gap-2">
              <input
                type="checkbox"
                checked={showSanskrit}
                onChange={(e) => setShowSanskrit(e.target.checked)}
                className="accent-primary"
              />
              Show Sanskrit Verse
            </label>
            <label className="inline-flex items-center gap-2">
              <input
                type="checkbox"
                checked={showWatermark}
                onChange={(e) => setShowWatermark(e.target.checked)}
                className="accent-primary"
              />
              Show Brand Watermark
            </label>
          </div>

          <div>
            <p className="mb-2 text-caption font-medium text-foreground-secondary">
              Choose Background from Asset Library
            </p>
            {visualAssets.length > 0 ? (
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                {visualAssets.slice(0, 8).map((asset) => {
                  const selected = activeBgUrl === asset.previewUrl;
                  return (
                    <button
                      key={asset.id}
                      type="button"
                      onClick={() => void handleSelectBackground(asset.previewUrl || "", asset.id)}
                      className={`group relative aspect-[4/3] overflow-hidden rounded-control border transition-all ${
                        selected ? "border-gold ring-2 ring-gold/40" : "border-border hover:border-primary-muted"
                      }`}
                      title={asset.name}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={asset.previewUrl}
                        alt={asset.name}
                        className="h-full w-full object-cover"
                      />
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="flex items-center gap-2 rounded-control border border-dashed border-border px-3 py-4 text-caption text-foreground-muted">
                <ImagePlus className="h-4 w-4 shrink-0" />
                <span>
                  No image files saved yet. Click &ldquo;Generate AI Visual&rdquo; above or upload
                  backgrounds in Asset Library.
                </span>
              </div>
            )}
          </div>

          <div className="border-t border-border pt-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-caption font-semibold uppercase tracking-wider text-foreground-secondary">
                AI Voiceover (Gemini 3.8 TTS)
              </h4>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={voice}
                  onChange={(e) => setVoice(e.target.value as typeof voice)}
                  className="rounded-control border border-border bg-surface px-2.5 py-1.5 text-small text-foreground"
                >
                  <option value="charon">Charon (Calm Mentor)</option>
                  <option value="achernar">Achernar (Warm Storyteller)</option>
                  <option value="kore">Kore (Clear Editorial)</option>
                  <option value="aoede">Aoede (Reflective)</option>
                </select>
                <button
                  type="button"
                  disabled={generatingVoiceover}
                  onClick={() => void handleGenerateVoiceover()}
                  className="inline-flex items-center gap-1.5 rounded-control border border-primary-muted bg-primary-muted/40 px-3 py-1.5 text-small font-medium text-gold hover:bg-primary-muted disabled:opacity-50"
                >
                  {generatingVoiceover ? (
                    <LoaderCircle className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Mic className="h-3.5 w-3.5" />
                  )}
                  {generatingVoiceover ? "Generating Audio…" : "Generate Voiceover"}
                </button>
              </div>
            </div>

            {localVoiceoverUrl || item.voiceoverUrl ? (
              <div className="mt-3 flex flex-wrap items-center gap-3">
                <audio
                  controls
                  src={localVoiceoverUrl || item.voiceoverUrl}
                  className="h-9 flex-1"
                />
                <a
                  href={localVoiceoverUrl || item.voiceoverUrl}
                  download
                  className="inline-flex items-center gap-1 rounded-control border border-border px-2.5 py-1.5 text-small text-foreground-secondary hover:bg-muted hover:text-foreground"
                >
                  <Download className="h-3.5 w-3.5" />
                  Audio
                </a>
              </div>
            ) : (
              <p className="mt-2 text-small text-foreground-muted">
                Generate a ready-to-use voiceover track from this piece&apos;s script for Reels or
                video narration.
              </p>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

function drawWrappedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  startY: number,
  maxWidth: number,
  lineHeight: number,
  maxLines: number,
): number {
  const words = text.trim().split(/\s+/);
  let line = "";
  let y = startY;
  let lineCount = 0;

  for (let i = 0; i < words.length; i += 1) {
    const testLine = line ? `${line} ${words[i]}` : words[i];
    if (ctx.measureText(testLine).width > maxWidth && line) {
      lineCount += 1;
      if (lineCount >= maxLines) {
        ctx.fillText(`${line}…`, x, y);
        return y;
      }
      ctx.fillText(line, x, y);
      line = words[i];
      y += lineHeight;
    } else {
      line = testLine;
    }
  }
  if (line) {
    ctx.fillText(line, x, y);
  }
  return y;
}
