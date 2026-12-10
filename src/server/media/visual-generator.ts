import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { readGeminiApiKey } from "@/lib/ai/generation-env";
import {
  generateBackgroundImageWithGemini,
  improviseVisualPromptWithGemini,
} from "@/lib/ai/gemini-generation";
import { MEDIA_GENERATED_DIR } from "@/server/persistence/paths";
import { createAsset } from "@/server/repositories/assets.repository";
import type { Asset } from "@/types/asset";

export type GeneratedVisualResult = {
  asset: Asset;
  source: "gemini" | "editorial_svg";
  artDirectedPrompt: string;
  conceptTitle: string;
  colorMood: string;
  compositionNotes: string;
  modelUsed?: string;
  fallbackReason?: string;
};

export async function generateAndStoreVisual(options: {
  ownerId: string;
  name: string;
  prompt: string;
  aspectRatio?: "1:1" | "4:5" | "9:16";
  themeMood?: string;
  tags?: string[];
}): Promise<GeneratedVisualResult> {
  const aspectRatio = options.aspectRatio ?? "4:5";
  const id = `asset-${Date.now()}-${randomUUID().slice(0, 8)}`;
  const now = new Date().toISOString();
  await mkdir(MEDIA_GENERATED_DIR, { recursive: true });

  // Step 1: Creative Designer improvises the raw concept into a composition-aware prompt
  const brief = await improviseVisualPromptWithGemini({
    concept: options.prompt,
    aspectRatio,
    themeMood: options.themeMood,
  });

  let source: "gemini" | "editorial_svg" = "editorial_svg";
  let modelUsed: string | undefined;
  let fallbackReason: string | undefined;
  let ext: "png" | "jpg" | "webp" | "svg" = "svg";
  let buffer: Buffer;

  if (readGeminiApiKey()) {
    try {
      const generated = await generateBackgroundImageWithGemini({
        prompt: brief.artDirectedPrompt,
        aspectRatio,
      });
      ext =
        generated.ext === "jpg" || generated.ext === "webp" || generated.ext === "png"
          ? generated.ext
          : "png";
      buffer = generated.buffer;
      modelUsed = generated.modelUsed;
      source = "gemini";
    } catch (error) {
      fallbackReason =
        error instanceof Error ? error.message : "Gemini image model unavailable on current tier.";
      buffer = Buffer.from(buildEditorialSvgBackdrop(brief.artDirectedPrompt, aspectRatio), "utf8");
      ext = "svg";
    }
  } else {
    fallbackReason = "GEMINI_API_KEY not configured; generated branded editorial vector backdrop.";
    buffer = Buffer.from(buildEditorialSvgBackdrop(brief.artDirectedPrompt, aspectRatio), "utf8");
    ext = "svg";
  }

  const fileName = `${id}.${ext}`;
  const filePath = path.join(MEDIA_GENERATED_DIR, fileName);
  await writeFile(filePath, buffer);

  const dimensions = dimensionsForAspect(aspectRatio);
  const asset = await createAsset({
    id,
    ownerId: options.ownerId,
    name: options.name.trim() || brief.conceptTitle || "GitaVerse Editorial Backdrop",
    type: ext,
    category: "backgrounds",
    tags: Array.from(new Set([...(options.tags ?? []), source, aspectRatio, "art-directed"])),
    dimensions,
    size: buffer.byteLength,
    previewTone: "indigo",
    previewUrl: `/api/media/generated/${fileName}`,
    createdAt: now,
    updatedAt: now,
    status: "active",
  });

  return {
    asset,
    source,
    artDirectedPrompt: brief.artDirectedPrompt,
    conceptTitle: brief.conceptTitle,
    colorMood: brief.colorMood,
    compositionNotes: brief.compositionNotes,
    modelUsed,
    fallbackReason,
  };
}

function dimensionsForAspect(aspectRatio: "1:1" | "4:5" | "9:16") {
  if (aspectRatio === "1:1") return { width: 1080, height: 1080 };
  if (aspectRatio === "9:16") return { width: 1080, height: 1920 };
  return { width: 1080, height: 1350 };
}

/**
 * High-aesthetic Deep Indigo + Antique Gold sacred geometry SVG backdrop.
 * Used cleanly whenever AI image generation isn't configured or available.
 */
export function buildEditorialSvgBackdrop(
  seedText: string,
  aspectRatio: "1:1" | "4:5" | "9:16" = "4:5",
): string {
  const { width, height } = dimensionsForAspect(aspectRatio);
  const cx = Math.round(width / 2);
  const cy = Math.round(height * 0.48);
  const hash = simpleHash(seedText);
  const rotation = hash % 45;
  const rings = [140, 210, 290, 380, 480];

  const petals = Array.from({ length: 12 }, (_, idx) => {
    const angle = idx * 30 + rotation;
    return `<ellipse cx="${cx}" cy="${cy - 175}" rx="34" ry="110" fill="none" stroke="#C8A24B" stroke-opacity="0.16" stroke-width="1.2" transform="rotate(${angle} ${cx} ${cy})" />`;
  }).join("\n    ");

  const ringMarkup = rings
    .map(
      (r, idx) =>
        `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="#F7D273" stroke-opacity="${(0.14 - idx * 0.02).toFixed(2)}" stroke-width="1" stroke-dasharray="${idx % 2 === 0 ? "none" : "4 8"}" />`,
    )
    .join("\n    ");

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">
  <defs>
    <radialGradient id="bgGlow" cx="50%" cy="46%" r="72%">
      <stop offset="0%" stop-color="#1A3359" />
      <stop offset="52%" stop-color="#0D192E" />
      <stop offset="100%" stop-color="#050914" />
    </radialGradient>
    <radialGradient id="goldAura" cx="50%" cy="48%" r="45%">
      <stop offset="0%" stop-color="#F7D273" stop-opacity="0.22" />
      <stop offset="55%" stop-color="#C8A24B" stop-opacity="0.06" />
      <stop offset="100%" stop-color="#050914" stop-opacity="0" />
    </radialGradient>
  </defs>
  <rect width="${width}" height="${height}" fill="url(#bgGlow)" />
  <rect width="${width}" height="${height}" fill="url(#goldAura)" />
  <g>
    ${ringMarkup}
    ${petals}
  </g>
  <rect x="36" y="36" width="${width - 72}" height="${height - 72}" rx="12" fill="none" stroke="#C8A24B" stroke-opacity="0.28" stroke-width="1.5" />
  <rect x="48" y="48" width="${width - 96}" height="${height - 96}" rx="8" fill="none" stroke="#F7D273" stroke-opacity="0.10" stroke-width="1" />
</svg>`;
}

function simpleHash(input: string): number {
  let h = 0;
  for (let i = 0; i < input.length; i += 1) {
    h = (h * 31 + input.charCodeAt(i)) >>> 0;
  }
  return h;
}
