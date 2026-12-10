"use client";

import { useMemo, useState } from "react";
import { Sparkles, Upload } from "lucide-react";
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
  const [generatingVisual, setGeneratingVisual] = useState(false);
  const [visualNotice, setVisualNotice] = useState<string | null>(null);

  async function handleGenerateVisual() {
    if (generatingVisual) return;
    setGeneratingVisual(true);
    setVisualNotice(null);
    try {
      const prompt =
        visualPrompt.trim() || "Sacred glowing temple lamp and lotus over deep indigo cosmic night";
      const result = await generateVisualAsset({
        prompt,
        aspectRatio: "4:5",
      });
      const promptPreview = result.artDirectedPrompt
        ? ` — Art-Directed Prompt: "${result.artDirectedPrompt}"`
        : "";
      setVisualNotice(
        result.source === "gemini"
          ? `Generated AI background "${result.asset.name}" (${result.modelUsed ?? "Gemini"})${promptPreview}`
          : `Saved editorial backdrop "${result.asset.name}" (${result.fallbackReason ?? "fallback"})${promptPreview}`,
      );
      setVisualPrompt("");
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
          Upload Asset
        </button>
      </div>

      <div className="flex flex-col gap-2 rounded-panel border border-border bg-surface p-3 sm:flex-row sm:items-center">
        <input
          type="text"
          value={visualPrompt}
          onChange={(e) => setVisualPrompt(e.target.value)}
          placeholder="Describe a GitaVerse background visual (e.g., Golden diya lamp on quiet temple stone)…"
          className="flex-1 rounded-control border border-border bg-background px-3 py-2 text-caption text-foreground placeholder:text-foreground-muted focus:outline-none focus:ring-2 focus:ring-ring"
        />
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
      {visualNotice ? (
        <p className="text-caption text-foreground-secondary">{visualNotice}</p>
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
