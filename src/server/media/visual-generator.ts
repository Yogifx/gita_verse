import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { readGeminiApiKey } from "@/lib/ai/generation-env";
import {
  generateBackgroundImageWithGemini,
  improviseVisualPromptWithGemini,
  type VisualPromptMode,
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
  promptMode?: VisualPromptMode;
  referenceImageDataUrl?: string;
  tags?: string[];
}): Promise<GeneratedVisualResult> {
  const aspectRatio = options.aspectRatio ?? "4:5";
  const promptMode: VisualPromptMode = options.promptMode === "exact" ? "exact" : "improvise";
  const id = `asset-${Date.now()}-${randomUUID().slice(0, 8)}`;
  const now = new Date().toISOString();
  await mkdir(MEDIA_GENERATED_DIR, { recursive: true });

  // Step 1: Creative Designer improvises raw concepts (or preserves exact prompt)
  const brief = await improviseVisualPromptWithGemini({
    concept: options.prompt,
    aspectRatio,
    themeMood: options.themeMood,
    promptMode,
    referenceImageDataUrl: options.referenceImageDataUrl,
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
        referenceImageDataUrl: options.referenceImageDataUrl,
        strictPrompt: promptMode === "exact",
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
 * Rich Cosmic Sanctuary SVG artwork plate inspired by luxury Indian heritage design.
 * Layers cosmic indigo sky, upper-right nebula glow, sculpted twilight clouds,
 * sacred lotus mandala halo, sweeping stardust arcs, and serene lower-right Krishna/lotus chiaroscuro.
 */
export function buildEditorialSvgBackdrop(
  seedText: string,
  aspectRatio: "1:1" | "4:5" | "9:16" = "4:5",
): string {
  const { width, height } = dimensionsForAspect(aspectRatio);
  const cx = Math.round(width / 2);
  const cy = Math.round(height * 0.36);
  const hash = simpleHash(seedText);
  const rotation = hash % 45;

  // Deterministic pseudo-random stars & stardust bokeh
  const stars = Array.from({ length: 72 }, (_, i) => {
    const sx = ((hash * 73 + i * 197) % (width - 80)) + 40;
    const sy = ((hash * 41 + i * 313) % Math.round(height * 0.68)) + 30;
    const r = (i % 5 === 0 ? 2.1 : i % 3 === 0 ? 1.4 : 0.9).toFixed(1);
    const op = (0.28 + ((i * 19) % 55) / 100).toFixed(2);
    return `<circle cx="${sx}" cy="${sy}" r="${r}" fill="#F8E9BE" fill-opacity="${op}" />`;
  }).join("\n    ");

  const bokeh = Array.from({ length: 28 }, (_, i) => {
    const bx = ((hash * 29 + i * 241) % (width - 120)) + 60;
    const by = Math.round(height * 0.28) + ((hash * 17 + i * 173) % Math.round(height * 0.64));
    const br = (2.5 + (i % 5) * 1.3).toFixed(1);
    const op = (0.12 + (i % 4) * 0.08).toFixed(2);
    return `<circle cx="${bx}" cy="${by}" r="${br}" fill="#F7D273" fill-opacity="${op}" />`;
  }).join("\n    ");

  const outerPetals = Array.from({ length: 16 }, (_, idx) => {
    const angle = idx * 22.5 + rotation;
    return `<path d="M ${cx} ${cy - 240} C ${cx + 24} ${cy - 190}, ${cx + 24} ${cy - 140}, ${cx} ${cy - 110} C ${cx - 24} ${cy - 140}, ${cx - 24} ${cy - 190}, ${cx} ${cy - 240} Z" fill="none" stroke="#C8A24B" stroke-opacity="0.16" stroke-width="1.2" transform="rotate(${angle} ${cx} ${cy})" />`;
  }).join("\n    ");

  const innerPetals = Array.from({ length: 12 }, (_, idx) => {
    const angle = idx * 30 + rotation + 15;
    return `<ellipse cx="${cx}" cy="${cy - 140}" rx="22" ry="62" fill="#F7D273" fill-opacity="0.025" stroke="#F7D273" stroke-opacity="0.18" stroke-width="1" transform="rotate(${angle} ${cx} ${cy})" />`;
  }).join("\n    ");

  const rings = [96, 155, 228, 292, 360]
    .map(
      (r, idx) =>
        `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="#F7D273" stroke-opacity="${(0.22 - idx * 0.03).toFixed(2)}" stroke-width="${idx % 2 === 0 ? 1.2 : 0.9}" stroke-dasharray="${idx % 2 === 0 ? "none" : "4 9"}" />`,
    )
    .join("\n    ");

  // Sculpted lower-horizon cosmic cloud layers
  const cloudBaseY = Math.round(height * 0.64);
  const clouds = `
    <path d="M -60 ${height} L -60 ${cloudBaseY + 60} Q ${width * 0.14} ${cloudBaseY - 40} ${width * 0.34} ${cloudBaseY + 35} Q ${width * 0.56} ${cloudBaseY - 55} ${width * 0.78} ${cloudBaseY + 15} Q ${width * 0.94} ${cloudBaseY - 25} ${width + 60} ${cloudBaseY + 45} L ${width + 60} ${height} Z" fill="#0A1530" fill-opacity="0.88" />
    <path d="M -40 ${height} L -40 ${cloudBaseY + 140} Q ${width * 0.22} ${cloudBaseY + 55} ${width * 0.45} ${cloudBaseY + 125} Q ${width * 0.72} ${cloudBaseY + 45} ${width + 40} ${cloudBaseY + 120} L ${width + 40} ${height} Z" fill="#070E20" fill-opacity="0.94" />
    <path d="M 0 ${height} L 0 ${cloudBaseY + 230} Q ${width * 0.3} ${cloudBaseY + 170} ${width * 0.64} ${cloudBaseY + 225} Q ${width * 0.86} ${cloudBaseY + 185} ${width} ${cloudBaseY + 235} L ${width} ${height} Z" fill="#040814" fill-opacity="0.96" />
  `;

  // Golden orbital stardust sweep arcs
  const stardustArcs = `
    <path d="M -60 ${Math.round(height * 0.14)} Q ${width * 0.52} ${Math.round(height * 0.01)} ${width + 40} ${Math.round(height * 0.27)}" fill="none" stroke="url(#goldRibbon)" stroke-width="2.2" stroke-opacity="0.55" />
    <path d="M -40 ${Math.round(height * 0.78)} Q ${width * 0.36} ${Math.round(height * 0.91)} ${width + 50} ${Math.round(height * 0.67)}" fill="none" stroke="url(#goldRibbon)" stroke-width="1.8" stroke-opacity="0.45" />
  `;

  // Serene lower-right chiaroscuro hero: Krishna Flute Silhouette (default) or Cosmic Lotus
  const lowerSeed = seedText.toLowerCase();
  const useLotusOnly =
    lowerSeed.includes("lotus") && !lowerSeed.includes("krishna") && !lowerSeed.includes("flute");

  const kx = Math.round(width * 0.76);
  const ky = Math.round(height * 0.78);
  const heroScale = aspectRatio === "9:16" ? 1 : aspectRatio === "4:5" ? 0.92 : 0.82;

  const heroArt = useLotusOnly
    ? `<g transform="translate(${Math.round(width * 0.5)}, ${Math.round(height * 0.84)}) scale(${heroScale})">
        <ellipse cx="0" cy="46" rx="180" ry="18" fill="#F7D273" fill-opacity="0.14" />
        <path d="M 0 -75 C 32 -35, 36 10, 0 38 C -36 10, -32 -35, 0 -75 Z" fill="#0B162C" stroke="#F7D273" stroke-opacity="0.65" stroke-width="2" />
        <path d="M -18 34 C -70 -4, -95 -36, -68 -52 C -42 -36, -24 -2, -12 34 Z" fill="#0B162C" stroke="#E8C266" stroke-opacity="0.55" stroke-width="1.6" />
        <path d="M 18 34 C 70 -4, 95 -36, 68 -52 C 42 -36, 24 -2, 12 34 Z" fill="#0B162C" stroke="#E8C266" stroke-opacity="0.55" stroke-width="1.6" />
        <path d="M -36 40 C -112 22, -138 -8, -108 -22 C -76 -8, -46 16, -24 40 Z" fill="#091224" stroke="#C8A24B" stroke-opacity="0.45" stroke-width="1.4" />
        <path d="M 36 40 C 112 22, 138 -8, 108 -22 C 76 -8, 46 16, 24 40 Z" fill="#091224" stroke="#C8A24B" stroke-opacity="0.45" stroke-width="1.4" />
      </g>`
    : `<g transform="translate(${kx}, ${ky}) scale(${heroScale})">
        <!-- Warm rim aura behind Krishna silhouette -->
        <circle cx="-18" cy="-86" r="145" fill="url(#krishnaRim)" />
        <!-- Peacock Feather Crest (Mor Pankh) -->
        <path d="M -16 -188 C -4 -258, 34 -282, 54 -254 C 42 -224, 18 -198, -4 -178 Z" fill="#091326" stroke="#F7D273" stroke-opacity="0.72" stroke-width="2" />
        <ellipse cx="32" cy="-248" rx="11" ry="15" fill="none" stroke="#F7D273" stroke-opacity="0.7" stroke-width="1.5" transform="rotate(24 32 -248)" />
        <circle cx="32" cy="-248" r="4.5" fill="#F7D273" fill-opacity="0.65" />
        <!-- Crown (Mukut) & Head Profile facing calmly left -->
        <path d="M -38 -154 C -28 -192, 18 -194, 34 -154 C 48 -142, 56 -112, 46 -78 C 42 -42, 54 -14, 72 22 L 96 190 L -112 190 C -92 108, -74 52, -52 14 C -40 -6, -42 -28, -48 -46 C -64 -58, -74 -72, -62 -82 C -74 -92, -68 -108, -56 -114 C -58 -130, -52 -144, -38 -154 Z" fill="#070E1E" stroke="url(#rimStroke)" stroke-width="2.2" />
        <!-- Delicate Golden Necklace / Kundal Earring -->
        <circle cx="12" cy="-76" r="7" fill="none" stroke="#F7D273" stroke-opacity="0.68" stroke-width="1.5" />
        <path d="M -42 20 Q 10 56 64 24" fill="none" stroke="#F7D273" stroke-opacity="0.55" stroke-width="2" />
        <!-- Bansuri Flute & Gentle Hands -->
        <line x1="-186" y1="-16" x2="54" y2="-74" stroke="#F7D273" stroke-opacity="0.88" stroke-width="5" stroke-linecap="round" />
        <line x1="-186" y1="-16" x2="54" y2="-74" stroke="#FFF4CE" stroke-opacity="0.45" stroke-width="1.5" stroke-linecap="round" />
        <path d="M -98 -24 C -94 -40, -76 -42, -70 -28 C -56 -10, -40 16, -24 28" fill="none" stroke="#F7D273" stroke-opacity="0.55" stroke-width="2" stroke-linecap="round" />
      </g>`;

  // Delicate antique-gold corner arcs matching temple folio design
  const corners = [
    `<path d="M 36 120 A 84 84 0 0 1 120 36" fill="none" stroke="#C8A24B" stroke-opacity="0.45" stroke-width="1.5" />`,
    `<path d="M ${width - 120} 36 A 84 84 0 0 1 ${width - 36} 120" fill="none" stroke="#C8A24B" stroke-opacity="0.45" stroke-width="1.5" />`,
    `<path d="M 36 ${height - 120} A 84 84 0 0 0 120 ${height - 36}" fill="none" stroke="#C8A24B" stroke-opacity="0.45" stroke-width="1.5" />`,
    `<path d="M ${width - 120} ${height - 36} A 84 84 0 0 0 ${width - 36} ${height - 120}" fill="none" stroke="#C8A24B" stroke-opacity="0.45" stroke-width="1.5" />`,
  ].join("\n  ");

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">
  <defs>
    <radialGradient id="bgGlow" cx="50%" cy="38%" r="76%">
      <stop offset="0%" stop-color="#192D58" />
      <stop offset="48%" stop-color="#0B1630" />
      <stop offset="100%" stop-color="#030712" />
    </radialGradient>
    <radialGradient id="nebulaGlow" cx="82%" cy="16%" r="34%">
      <stop offset="0%" stop-color="#F7D273" stop-opacity="0.22" />
      <stop offset="42%" stop-color="#7B5E2E" stop-opacity="0.10" />
      <stop offset="100%" stop-color="#050914" stop-opacity="0" />
    </radialGradient>
    <radialGradient id="goldAura" cx="50%" cy="36%" r="42%">
      <stop offset="0%" stop-color="#F7D273" stop-opacity="0.26" />
      <stop offset="52%" stop-color="#C8A24B" stop-opacity="0.08" />
      <stop offset="100%" stop-color="#050914" stop-opacity="0" />
    </radialGradient>
    <radialGradient id="krishnaRim" cx="35%" cy="40%" r="60%">
      <stop offset="0%" stop-color="#F7D273" stop-opacity="0.24" />
      <stop offset="55%" stop-color="#C8A24B" stop-opacity="0.08" />
      <stop offset="100%" stop-color="#030712" stop-opacity="0" />
    </radialGradient>
    <linearGradient id="goldRibbon" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#F7D273" stop-opacity="0" />
      <stop offset="50%" stop-color="#FFF0B8" stop-opacity="0.85" />
      <stop offset="100%" stop-color="#C8A24B" stop-opacity="0" />
    </linearGradient>
    <linearGradient id="rimStroke" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#FFF0BA" stop-opacity="0.85" />
      <stop offset="50%" stop-color="#C8A24B" stop-opacity="0.45" />
      <stop offset="100%" stop-color="#091326" stop-opacity="0.2" />
    </linearGradient>
  </defs>
  <rect width="${width}" height="${height}" fill="url(#bgGlow)" />
  <rect width="${width}" height="${height}" fill="url(#nebulaGlow)" />
  <rect width="${width}" height="${height}" fill="url(#goldAura)" />
  <g>${stars}</g>
  <g>${rings}${outerPetals}${innerPetals}</g>
  <g>${clouds}</g>
  <g>${stardustArcs}${bokeh}</g>
  ${heroArt}
  ${corners}
  <rect x="36" y="36" width="${width - 72}" height="${height - 72}" rx="14" fill="none" stroke="#C8A24B" stroke-opacity="0.32" stroke-width="1.4" />
  <rect x="48" y="48" width="${width - 96}" height="${height - 96}" rx="9" fill="none" stroke="#F7D273" stroke-opacity="0.12" stroke-width="1" />
</svg>`;
}

function simpleHash(input: string): number {
  let h = 0;
  for (let i = 0; i < input.length; i += 1) {
    h = (h * 31 + input.charCodeAt(i)) >>> 0;
  }
  return h;
}
