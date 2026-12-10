"use client";

import { useMemo, useRef, useState } from "react";
import { ImagePlus, Sparkles, Upload, X } from "lucide-react";
import { useAssetStore } from "@/features/media/store/use-asset-store";
import {
  filterAssetsByCategory,
  getActiveAssets,
  searchAssets,
} from "@/features/media/lib/selectors";
import { ASSET_LIBRARY_FILTERS, type AssetFilterKey } from "@/constants/assets";
import { AssetSearch } from "@/features/media/components/AssetSearch";
import { AssetFilters } from "@/features/media/components/AssetFilters";
import { AssetGrid } from "@/features/media/components/AssetGrid";
import { UploadAssetModal } from "@/features/media/components/UploadAssetModal";
import { AssetPreviewModal } from "@/features/media/components/AssetPreviewModal";
import { WorkspaceLoading } from "@/components/shared/WorkspaceLoading";

export function AssetLibrary() {
  const assets = useAssetStore((s) => s.assets);
  const isHydrated = useAssetStore((s) => s.isHydrated);
  const generateVisualAsset = useAssetStore((s) => s.generateVisualAsset);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<AssetFilterKey>("all");
  const [uploadOpen, setUploadOpen] = useState(false);
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [visualPrompt, setVisualPrompt] = useState("");
  const [aspectRatio, setAspectRatio] = useState<"9:16" | "4:5" | "1:1">("9:16");
  const [promptMode, setPromptMode] = useState<"improvise" | "exact">("improvise");
  const [refDataUrl, setRefDataUrl] = useState<string | undefined>(undefined);
  const [refFileName, setRefFileName] = useState<string | null>(null);
  const [generatingVisual, setGeneratingVisual] = useState(false);
  const [visualNotice, setVisualNotice] = useState<string | null>(null);
  const refInputRef = useRef<HTMLInputElement | null>(null);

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

  async function handleGenerateVisual() {
    if (generatingVisual) return;
    setGeneratingVisual(true);
    setVisualNotice(null);
    try {
      const prompt =
        visualPrompt.trim() ||
        "Celestial violet-to-lavender sky above calm sacred lotus waters with golden dawn light rays, quiet dark top zone for scripture, photorealistic 3D devotional art, zero text";
      const result = await generateVisualAsset({
        prompt,
        aspectRatio,
        promptMode,
        referenceImageDataUrl: refDataUrl,
      });
      const promptPreview = result.artDirectedPrompt
        ? ` — Art-Directed Prompt: "${result.artDirectedPrompt.slice(0, 180)}${result.artDirectedPrompt.length > 180 ? "…" : ""}"`
        : "";
      setVisualNotice(
        result.source === "gemini"
          ? `Generated AI background "${result.asset.name}" (${result.modelUsed ?? "Gemini"})${promptPreview}`
          : `Saved fallback vector plate "${result.asset.name}" — Reason: ${result.fallbackReason ?? "AI image unavailable"}${promptPreview}`,
      );
      if (result.source === "gemini") {
        setVisualPrompt("");
      }
    } catch (error) {
      setVisualNotice(error instanceof Error ? error.message : "Could not generate visual.");
    } finally {
      setGeneratingVisual(false);
    }
  }

  const searched = useMemo(
    () => searchAssets(getActiveAssets(assets), query),
    [assets, query],
  );

  const counts = useMemo(() => {
    const result: Record<string, number> = {};
    for (const filterOption of ASSET_LIBRARY_FILTERS) {
      result[filterOption.key] = filterAssetsByCategory(searched, filterOption.key).length;
    }
    return result;
  }, [searched]);

  const visible = useMemo(() => filterAssetsByCategory(searched, filter), [searched, filter]);

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <AssetSearch value={query} onChange={setQuery} className="sm:max-w-md" />
        <button
          type="button"
          onClick={() => setUploadOpen(true)}
          className="inline-flex shrink-0 items-center justify-center gap-2 rounded-control bg-primary px-4 py-2.5 text-caption font-medium text-foreground-on-primary transition-colors duration-fast hover:bg-primary-hover"
        >
          <Upload className="h-4 w-4" />
          Upload Custom Background
        </button>
      </div>

      <div className="flex flex-col gap-3 rounded-panel border border-border bg-surface p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-caption font-semibold text-foreground">
              AI Devotional Background Studio (Nano Banana / Style Reference)
            </p>
            <p className="text-small text-foreground-muted">
              Paste a detailed art-direction prompt or attach a visual style reference image. Requires
              a Gemini Pay-as-you-go API key for live photorealistic PNG generation.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={aspectRatio}
              onChange={(e) => setAspectRatio(e.target.value as typeof aspectRatio)}
              className="rounded-control border border-border bg-background px-2.5 py-1.5 text-small text-foreground"
              aria-label="Aspect ratio"
            >
              <option value="9:16">9:16 (Reels / Shorts)</option>
              <option value="4:5">4:5 (Carousel / Post)</option>
              <option value="1:1">1:1 (Square)</option>
            </select>
            <select
              value={promptMode}
              onChange={(e) => setPromptMode(e.target.value as typeof promptMode)}
              className="rounded-control border border-border bg-background px-2.5 py-1.5 text-small text-foreground"
              aria-label="Prompt mode"
            >
              <option value="improvise">AI Creative Director (Improvise)</option>
              <option value="exact">Use My Exact Prompt</option>
            </select>
          </div>
        </div>

        <textarea
          rows={3}
          value={visualPrompt}
          onChange={(e) => setVisualPrompt(e.target.value)}
          placeholder="Paste your full art-direction prompt (e.g., Divine lotus & Krishna chiaroscuro, violet-to-lavender sky, golden sunbeams, zero text)…"
          className="w-full rounded-control border border-border bg-background px-3 py-2 text-caption text-foreground placeholder:text-foreground-muted focus:outline-none focus:ring-2 focus:ring-ring"
        />

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={refInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => handleReferenceFileChange(e.target.files?.[0] ?? null)}
            />
            <button
              type="button"
              onClick={() => refInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-control border border-border bg-background px-3 py-1.5 text-small text-foreground-secondary hover:bg-muted hover:text-foreground"
            >
              <ImagePlus className="h-3.5 w-3.5" />
              {refFileName ? `Reference: ${refFileName}` : "Attach Style Reference"}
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
                Clear
              </button>
            ) : null}
          </div>

          <button
            type="button"
            disabled={generatingVisual}
            onClick={() => void handleGenerateVisual()}
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-control border border-primary-muted bg-primary-muted/40 px-4 py-2 text-caption font-medium text-gold transition-colors duration-fast hover:bg-primary-muted disabled:opacity-50"
          >
            <Sparkles className="h-4 w-4" />
            {generatingVisual ? "Generating Visual…" : "Generate AI Background"}
          </button>
        </div>
      </div>

      {visualNotice ? (
        <div className="rounded-control border border-gold/25 bg-surface px-3.5 py-2.5 text-caption text-foreground-secondary">
          {visualNotice}
        </div>
      ) : null}

      <AssetFilters active={filter} onChange={setFilter} counts={counts} />

      {isHydrated ? (
        <AssetGrid
          assets={visible}
          hasAnyAssets={assets.length > 0}
          onSelect={setPreviewId}
          onUpload={() => setUploadOpen(true)}
        />
      ) : (
        <WorkspaceLoading label="Loading assets…" />
      )}

      <UploadAssetModal open={uploadOpen} onClose={() => setUploadOpen(false)} />
      <AssetPreviewModal assetId={previewId} onClose={() => setPreviewId(null)} />
    </div>
  );
}
