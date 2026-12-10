"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  Film,
  ImagePlus,
  LoaderCircle,
  Mic,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Upload,
  X,
} from "lucide-react";
import { apiPost, ApiError } from "@/lib/api/client";
import { useAssetStore } from "@/features/media/store/use-asset-store";
import { useContentStore } from "@/features/content/store/use-content-store";
import {
  renderGitaVerseFrame,
  splitSanskritLines,
  type VisualLayoutMode,
} from "@/features/studio/lib/cosmic-reel-renderer";
import { exportCosmicReelVideo } from "@/features/studio/lib/reel-video-exporter";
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

const REEL_DURATION_SEC = 10;

export function VisualPreviewStudio({ item, output, citation }: VisualPreviewStudioProps) {
  const assets = useAssetStore((s) => s.assets);
  const generateVisualAsset = useAssetStore((s) => s.generateVisualAsset);
  const uploadAssetFile = useAssetStore((s) => s.uploadAssetFile);
  const updateContentItem = useContentStore((s) => s.updateContentItem);
  const refreshContent = useContentStore((s) => s.refresh);
  const paletteId = useMasterThemeStore((s) => s.paletteId);
  const fontStyle = useMasterThemeStore((s) => s.fontStyle);
  const borderStyle = useMasterThemeStore((s) => s.borderStyle);
  const watermarkHandle = useMasterThemeStore((s) => s.watermarkHandle);
  const activePalette = MASTER_PALETTES[paletteId];

  const [frameIndex, setFrameIndex] = useState(0);
  const [layoutMode, setLayoutMode] = useState<VisualLayoutMode>("cosmic-sanctuary");
  const [overlayOpacity, setOverlayOpacity] = useState(0.52);
  const [showSanskrit, setShowSanskrit] = useState(true);
  const [showWatermark, setShowWatermark] = useState(true);
  const [isPlaying, setIsPlaying] = useState(true);
  const [elapsedSec, setElapsedSec] = useState(4.8);
  const [customPrompt, setCustomPrompt] = useState("");
  const [promptMode, setPromptMode] = useState<"improvise" | "exact">("improvise");
  const [refDataUrl, setRefDataUrl] = useState<string | undefined>(undefined);
  const [refFileName, setRefFileName] = useState<string | null>(null);
  const [generatingBg, setGeneratingBg] = useState(false);
  const [uploadingBg, setUploadingBg] = useState(false);

  const bgUploadInputRef = useRef<HTMLInputElement | null>(null);
  const refUploadInputRef = useRef<HTMLInputElement | null>(null);
  const [exportingPng, setExportingPng] = useState(false);
  const [exportingVideoPct, setExportingVideoPct] = useState<number | null>(null);
  const [voice, setVoice] = useState<"charon" | "achernar" | "kore" | "aoede">("charon");
  const [generatingVoiceover, setGeneratingVoiceover] = useState(false);
  const [localVoiceoverUrl, setLocalVoiceoverUrl] = useState<string | undefined>(item.voiceoverUrl);
  const [notice, setNotice] = useState<string | null>(null);

  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const loadedBgRef = useRef<HTMLImageElement | null>(null);
  const [bgReadyTick, setBgReadyTick] = useState(0);

  const visualAssets = useMemo(
    () => assets.filter((a) => !a.status || a.status === "active").filter((a) => Boolean(a.previewUrl)),
    [assets],
  );

  const activeBgUrl = item.visualUrl || "";
  const refLabel = citation?.label || `Bhagavad Gita ${item.reference.chapter}.${item.reference.verseLabel}`;
  const sanskritText = citation?.sanskrit || item.shloka || "";
  const sanskritLines = useMemo(() => splitSanskritLines(sanskritText), [sanskritText]);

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
  const canvasWidth = 1080;
  const canvasHeight = isReel ? 1920 : item.format === "carousel" ? 1350 : 1080;
  const aspectClass = isReel
    ? "aspect-[9/16] max-w-[310px]"
    : item.format === "carousel"
      ? "aspect-[4/5] max-w-[360px]"
      : "aspect-square max-w-[360px]";

  // Load selected background asset into Image object for canvas compositing
  useEffect(() => {
    let cancelled = false;
    if (!activeBgUrl) {
      loadedBgRef.current = null;
      setBgReadyTick((t) => t + 1);
      return;
    }
    loadImage(activeBgUrl)
      .then((img) => {
        if (!cancelled) {
          loadedBgRef.current = img;
          setBgReadyTick((t) => t + 1);
        }
      })
      .catch(() => {
        if (!cancelled) {
          loadedBgRef.current = null;
          setBgReadyTick((t) => t + 1);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [activeBgUrl]);

  // Real-time motion loop for Cosmic Sanctuary playback
  useEffect(() => {
    if (!isPlaying || layoutMode !== "cosmic-sanctuary") return;
    let rafId = 0;
    let lastTs = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.08, (now - lastTs) / 1000);
      lastTs = now;
      setElapsedSec((prev) => {
        const next = prev + dt;
        return next >= REEL_DURATION_SEC ? 0 : next;
      });
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying, layoutMode]);

  // Paint current visual frame onto preview canvas
  useEffect(() => {
    const canvas = previewCanvasRef.current;
    if (!canvas || !currentFrame) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    renderGitaVerseFrame(ctx, {
      width: canvasWidth,
      height: canvasHeight,
      elapsedSec: layoutMode === "cosmic-sanctuary" ? elapsedSec : REEL_DURATION_SEC,
      durationSec: REEL_DURATION_SEC,
      badge: currentFrame.badge,
      headline: currentFrame.headline,
      sanskritLines,
      body: currentFrame.body,
      cta: currentFrame.cta,
      showSanskrit: showSanskrit && currentFrame.showSanskrit,
      showWatermark,
      watermarkHandle: watermarkHandle || "@gitaverse.studio",
      overlayOpacity,
      palette: activePalette,
      paletteId,
      fontStyle,
      borderStyle,
      layoutMode,
      bgImage: loadedBgRef.current,
    });
  }, [
    activePalette,
    bgReadyTick,
    borderStyle,
    canvasHeight,
    canvasWidth,
    currentFrame,
    elapsedSec,
    fontStyle,
    layoutMode,
    overlayOpacity,
    paletteId,
    sanskritLines,
    showSanskrit,
    showWatermark,
    watermarkHandle,
  ]);

  async function handleSelectBackground(url: string, assetId?: string) {
    setNotice(null);
    await updateContentItem(item.id, {
      visualUrl: url,
      visualAssetId: assetId,
    });
  }

  function handleReferenceFileChange(file: File | null) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setRefDataUrl(reader.result);
        setRefFileName(file.name);
      }
    };
    reader.readAsDataURL(file);
  }

  async function handleUploadBackgroundFile(file: File | null) {
    if (!file || uploadingBg) return;
    setUploadingBg(true);
    setNotice(null);
    try {
      const asset = await uploadAssetFile({
        file,
        name: file.name.replace(/\.[^/.]+$/, "") || `BG ${item.reference.chapter}.${item.reference.verseLabel} Custom`,
        category: "backgrounds",
        tags: [`bg-${item.reference.chapter}-${item.reference.verseLabel}`, "custom-upload"],
      });
      await updateContentItem(item.id, {
        visualUrl: asset.previewUrl,
        visualAssetId: asset.id,
      });
      setNotice(`Uploaded & attached background "${asset.name}".`);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Could not upload background.");
    } finally {
      setUploadingBg(false);
    }
  }

  async function handleGenerateBackground() {
    if (generatingBg) return;
    setGeneratingBg(true);
    setNotice(null);
    try {
      const prompt =
        customPrompt.trim() ||
        `3D photorealistic devotional artwork for ${refLabel}: ${item.keyLearning || item.title}. Deep violet-to-lavender upper sky, golden sunlight, floating pink lotus on sacred calm water, zero text.`;
      const res = await generateVisualAsset({
        name: `BG ${item.reference.chapter}.${item.reference.verseLabel} Visual`,
        prompt,
        aspectRatio: isReel ? "9:16" : item.format === "carousel" ? "4:5" : "1:1",
        promptMode,
        referenceImageDataUrl: refDataUrl,
        tags: [`bg-${item.reference.chapter}-${item.reference.verseLabel}`, "cosmic-sanctuary"],
      });
      await updateContentItem(item.id, {
        visualUrl: res.asset.previewUrl,
        visualAssetId: res.asset.id,
      });
      setNotice(
        res.source === "gemini"
          ? `Generated AI visual (${res.modelUsed ?? "Gemini"}) — Prompt: "${res.artDirectedPrompt ?? ""}"`
          : `Saved fallback plate (${res.fallbackReason ?? "AI image unavailable"}) — Art-Directed Prompt ready to copy: "${res.artDirectedPrompt ?? ""}"`,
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
      const exportCanvas = document.createElement("canvas");
      exportCanvas.width = canvasWidth;
      exportCanvas.height = canvasHeight;
      const ctx = exportCanvas.getContext("2d");
      if (!ctx) return;

      renderGitaVerseFrame(ctx, {
        width: canvasWidth,
        height: canvasHeight,
        elapsedSec: Math.max(6.8, elapsedSec),
        durationSec: REEL_DURATION_SEC,
        badge: currentFrame.badge,
        headline: currentFrame.headline,
        sanskritLines,
        body: currentFrame.body,
        cta: currentFrame.cta,
        showSanskrit: showSanskrit && currentFrame.showSanskrit,
        showWatermark,
        watermarkHandle: watermarkHandle || "@gitaverse.studio",
        overlayOpacity,
        palette: activePalette,
        paletteId,
        fontStyle,
        borderStyle,
        layoutMode,
        bgImage: loadedBgRef.current,
      });

      const dataUrl = exportCanvas.toDataURL("image/png");
      const link = document.createElement("a");
      link.href = dataUrl;
      link.download = `gitaverse-bg-${item.reference.chapter}-${item.reference.verseLabel}-${item.format}-frame-${safeIndex + 1}.png`;
      link.click();
    } finally {
      setExportingPng(false);
    }
  }

  async function handleExportVideo() {
    if (!currentFrame || exportingVideoPct !== null) return;
    setNotice(null);
    setExportingVideoPct(0);
    try {
      await exportCosmicReelVideo({
        width: canvasWidth,
        height: canvasHeight,
        durationSec: REEL_DURATION_SEC,
        badge: currentFrame.badge,
        headline: currentFrame.headline,
        sanskritLines,
        body: currentFrame.body,
        cta: currentFrame.cta,
        showSanskrit: showSanskrit && currentFrame.showSanskrit,
        showWatermark,
        watermarkHandle: watermarkHandle || "@gitaverse.studio",
        overlayOpacity,
        palette: activePalette,
        paletteId,
        fontStyle,
        borderStyle,
        layoutMode,
        bgImage: loadedBgRef.current,
        voiceoverUrl: localVoiceoverUrl || item.voiceoverUrl,
        filename: `gitaverse-bg-${item.reference.chapter}-${item.reference.verseLabel}-${item.format}.webm`,
        onProgress: (pct) => setExportingVideoPct(pct),
      });
      setNotice("Exported 1080p animated Cosmic Sanctuary Reel video (.webm).");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Video export failed in this browser.");
    } finally {
      setExportingVideoPct(null);
    }
  }

  return (
    <section className="flex flex-col gap-4 rounded-panel border border-border bg-surface p-4 md:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-caption font-medium text-gold">Visual Studio &amp; Motion Reel Exporter</p>
          <h2 className="mt-0.5 font-display text-h3 text-foreground">
            Live Cosmic Canvas &amp; Production Export
          </h2>
          <p className="mt-1 text-caption text-foreground-secondary">
            Preview rotating sacred mandala geometry, progressive Sanskrit + English reveal, or
            export 1080p PNGs, animated `.webm` Reels, and layered motion HTML directly.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={exportingVideoPct !== null}
            onClick={() => void handleExportVideo()}
            className="inline-flex items-center gap-1.5 rounded-control border border-gold/40 bg-gold/15 px-3.5 py-2 text-caption font-medium text-gold transition-colors duration-fast hover:bg-gold/25 disabled:opacity-50"
          >
            {exportingVideoPct !== null ? (
              <LoaderCircle className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Film className="h-3.5 w-3.5" />
            )}
            {exportingVideoPct !== null ? `Recording ${exportingVideoPct}%…` : "Export Video (.webm)"}
          </button>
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
        {/* Live Animated 1080p Canvas Preview */}
        <div className="flex flex-col items-center gap-3">
          <div className="inline-flex rounded-control border border-border bg-background p-1 text-small">
            <button
              type="button"
              onClick={() => setLayoutMode("cosmic-sanctuary")}
              className={`rounded-control px-2.5 py-1 font-medium transition-colors ${
                layoutMode === "cosmic-sanctuary"
                  ? "bg-primary-muted text-gold"
                  : "text-foreground-secondary hover:text-foreground"
              }`}
            >
              Cosmic Sanctuary
            </button>
            <button
              type="button"
              onClick={() => setLayoutMode("editorial-card")}
              className={`rounded-control px-2.5 py-1 font-medium transition-colors ${
                layoutMode === "editorial-card"
                  ? "bg-primary-muted text-gold"
                  : "text-foreground-secondary hover:text-foreground"
              }`}
            >
              Editorial Card
            </button>
          </div>

          <div
            className={`relative w-full overflow-hidden rounded-panel border border-gold/30 shadow-xl ${aspectClass}`}
          >
            <canvas
              ref={previewCanvasRef}
              width={canvasWidth}
              height={canvasHeight}
              className="block h-full w-full object-contain"
            />
          </div>

          {layoutMode === "cosmic-sanctuary" ? (
            <div className="flex w-full max-w-[340px] items-center gap-2 rounded-control border border-border bg-background px-2.5 py-1.5">
              <button
                type="button"
                onClick={() => setIsPlaying((p) => !p)}
                className="rounded-control p-1 text-gold hover:bg-muted"
                aria-label={isPlaying ? "Pause motion" : "Play motion"}
              >
                {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              </button>
              <button
                type="button"
                onClick={() => {
                  setElapsedSec(0);
                  setIsPlaying(true);
                }}
                className="rounded-control p-1 text-foreground-secondary hover:bg-muted hover:text-foreground"
                aria-label="Restart animation"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
              <input
                type="range"
                min={0}
                max={REEL_DURATION_SEC}
                step={0.1}
                value={elapsedSec}
                onChange={(e) => {
                  setIsPlaying(false);
                  setElapsedSec(Number(e.target.value));
                }}
                className="flex-1 accent-primary"
                aria-label="Timeline scrubber"
              />
              <span className="w-10 text-right font-mono text-[11px] text-foreground-secondary">
                {elapsedSec.toFixed(1)}s
              </span>
            </div>
          ) : null}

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
              Background &amp; Layer Controls
            </h3>
            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={bgUploadInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => void handleUploadBackgroundFile(e.target.files?.[0] ?? null)}
              />
              <button
                type="button"
                disabled={uploadingBg}
                onClick={() => bgUploadInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-control border border-border bg-surface px-3 py-1.5 text-small font-medium text-foreground-secondary hover:bg-muted hover:text-foreground disabled:opacity-50"
              >
                {uploadingBg ? (
                  <LoaderCircle className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Upload className="h-3.5 w-3.5" />
                )}
                {uploadingBg ? "Uploading…" : "Upload Background"}
              </button>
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
          </div>

          {/* Custom Art Direction Prompt & Style Reference */}
          <div className="flex flex-col gap-2 rounded-control border border-border bg-surface/60 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-small font-medium text-foreground-secondary">
                Custom Art Direction Prompt ({isReel ? "9:16" : item.format === "carousel" ? "4:5" : "1:1"})
              </span>
              <select
                value={promptMode}
                onChange={(e) => setPromptMode(e.target.value as typeof promptMode)}
                className="rounded-control border border-border bg-background px-2 py-1 text-small text-foreground"
                aria-label="Prompt generation mode"
              >
                <option value="improvise">AI Creative Director (Improvise)</option>
                <option value="exact">Use Exact Prompt</option>
              </select>
            </div>
            <textarea
              rows={3}
              value={customPrompt}
              onChange={(e) => setCustomPrompt(e.target.value)}
              placeholder="Paste your full art-direction prompt here (e.g. Krishna's divine foot on blooming pink lotus, violet-to-lavender sky, golden sunlight, zero text)…"
              className="w-full rounded-control border border-border bg-background px-2.5 py-2 text-small text-foreground placeholder:text-foreground-muted focus:outline-none focus:ring-2 focus:ring-ring"
            />
            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={refUploadInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => handleReferenceFileChange(e.target.files?.[0] ?? null)}
              />
              <button
                type="button"
                onClick={() => refUploadInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-control border border-border bg-background px-2.5 py-1 text-small text-foreground-secondary hover:bg-muted hover:text-foreground"
              >
                <ImagePlus className="h-3.5 w-3.5" />
                {refFileName ? `Ref: ${refFileName}` : "Attach Style Reference"}
              </button>
              {refDataUrl ? (
                <button
                  type="button"
                  onClick={() => {
                    setRefDataUrl(undefined);
                    setRefFileName(null);
                  }}
                  className="inline-flex items-center gap-1 rounded-control px-2 py-1 text-small text-foreground-muted hover:text-foreground"
                >
                  <X className="h-3 w-3" />
                  Clear Ref
                </button>
              ) : null}
            </div>
          </div>

          {notice ? (
            <div className="rounded-control border border-gold/25 bg-surface px-3 py-2 text-caption text-foreground-secondary">
              {notice}
            </div>
          ) : null}

          <label className="flex flex-col gap-1.5">
            <span className="text-caption text-foreground-secondary">
              Atmosphere Scrim Depth ({Math.round(overlayOpacity * 100)}%)
            </span>
            <input
              type="range"
              min={0.15}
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
              Show GitaVerse Studio Seal
            </label>
          </div>

          <div>
            <p className="mb-2 text-caption font-medium text-foreground-secondary">
              Choose Background Artwork from Asset Library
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
                        selected
                          ? "border-gold ring-2 ring-gold/40"
                          : "border-border hover:border-primary-muted"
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
                  No image files saved yet. Click &ldquo;Generate Cosmic AI Visual&rdquo; above or
                  upload backgrounds in Asset Library.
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
                Generate a ready-to-use voiceover track — automatically synced into Video Exports
                (`.webm`) when present.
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
