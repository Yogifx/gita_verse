import { randomUUID } from "node:crypto";
import {
  briefDraftFromVerseSource,
  resolveStudioProjectId,
} from "@/features/studio/lib/verse-create";
import { DEFAULT_PUBLISH_PLATFORMS } from "@/features/studio/lib/creation-status";
import {
  contentFormatFromBrief,
  generationFormatFromContent,
  generationRequestFromBrief,
  titleFromGenerationInput,
} from "@/features/content/lib/brief-generation";
import {
  assertContentOutput,
  audienceLineFromBrief,
  htmlFromContentOutput,
} from "@/features/content/lib/content-output";
import { readGenerationAdapter } from "@/lib/ai/generation-env";
import {
  synthesizeBriefDeterministic,
  synthesizeBriefWithGemini,
} from "@/lib/ai/gemini-generation";
import {
  createDeterministicGenerationPort,
  getGenerationPort,
} from "@/server/content/generation-port";
import { generateAndStoreVisual } from "@/server/media/visual-generator";
import { ValidationError } from "@/server/persistence/errors";
import { createContentBrief } from "@/server/repositories/briefs.repository";
import { createContentItem, listContentItems } from "@/server/repositories/content.repository";
import {
  getChapterDetail,
  getVerseCitationByAddress,
  listChapters,
} from "@/server/repositories/knowledge.repository";
import { listProjects } from "@/server/repositories/projects.repository";
import type { BriefAudience, BriefFormat, BriefTone } from "@/types/brief";
import type { ContentItem } from "@/types/content";

export type AutoProduceFormat = Extract<BriefFormat, "reel" | "carousel" | "post">;

export type AutoProduceInput = {
  ownerId: string;
  projectId?: string;
  mode: "uncovered" | "chapter" | "custom";
  chapter?: number;
  verses?: string[];
  count?: number;
  formats: AutoProduceFormat[];
  audience?: BriefAudience;
  tone?: BriefTone;
  generateVisual?: boolean;
};

export type AutoProduceResult = {
  items: ContentItem[];
  summary: {
    versesProcessed: string[];
    itemsCreated: number;
    adapterUsed: string;
    visualsGenerated: number;
    warnings: string[];
  };
};

// High-impact starting verses across all 18 chapters for automatic curation
const CURATED_VERSES_BY_CHAPTER: Record<number, number[]> = {
  1: [1, 47],
  2: [47, 48, 20, 62, 70],
  3: [19, 27, 35],
  4: [7, 8, 18, 38],
  5: [10, 29],
  6: [5, 6, 35],
  7: [7, 14],
  8: [6, 7],
  9: [22, 26, 27],
  10: [20, 41],
  11: [33, 55],
  12: [13, 15],
  13: [8, 28],
  14: [22, 26],
  15: [7, 15],
  16: [1, 21],
  17: [15, 20],
  18: [45, 66, 78],
};

export async function autoProduceContent(input: AutoProduceInput): Promise<AutoProduceResult> {
  const formats = Array.from(new Set(input.formats)).filter(
    (f): f is AutoProduceFormat => f === "reel" || f === "carousel" || f === "post",
  );
  if (formats.length === 0) {
    throw new ValidationError("Select at least one format (Reel, Carousel, or Post).");
  }

  const projects = await listProjects(input.ownerId);
  const projectId = input.projectId?.trim() || resolveStudioProjectId(projects);
  if (!projectId) {
    throw new ValidationError("Create a Knowledge Project before running auto-production.");
  }

  const existingItems = await listContentItems(input.ownerId);
  const coveredRefs = new Set(
    existingItems
      .filter((item) => !item.archived && item.reference.chapter > 0)
      .map((item) => `${item.reference.chapter}.${item.reference.verseLabel}`),
  );
  const coveredChapters = new Set(
    existingItems
      .filter((item) => !item.archived && item.reference.chapter > 0)
      .map((item) => item.reference.chapter),
  );

  const count = Math.min(Math.max(input.count ?? 1, 1), 7);
  const targetAddresses = await selectTargetAddresses({
    mode: input.mode,
    chapter: input.chapter,
    verses: input.verses,
    count,
    coveredRefs,
    coveredChapters,
  });

  if (targetAddresses.length === 0) {
    throw new ValidationError("No matching verses could be resolved for this batch.");
  }

  const audience: BriefAudience = input.audience ?? "general_audience";
  const tone: BriefTone = input.tone ?? "reflective";
  const adapterUsed = readGenerationAdapter();
  const createdItems: ContentItem[] = [];
  const warnings: string[] = [];
  const fallbackPort = createDeterministicGenerationPort();
  let visualsGenerated = 0;

  for (let dayIdx = 0; dayIdx < targetAddresses.length; dayIdx += 1) {
    const address = targetAddresses[dayIdx];
    const citation = await getVerseCitationByAddress(address);

    // Synthesize unified brief insights (Gemini with automatic fallback if capacity spikes)
    let synthesized;
    try {
      synthesized = await synthesizeBriefWithGemini({
        citation,
        format: formats[0],
        audience,
        tone,
      });
    } catch (error) {
      const msg = error instanceof Error ? error.message : "AI brief synthesis unavailable";
      warnings.push(`BG ${citation.reference} brief: ${msg} (used verified corpus fallback)`);
      synthesized = synthesizeBriefDeterministic(citation);
    }

    let visualAssetId: string | undefined;
    let visualUrl: string | undefined;
    if (input.generateVisual) {
      const visual = await generateAndStoreVisual({
        ownerId: input.ownerId,
        name: `BG ${citation.reference} · ${citation.chapterNameTransliterated}`,
        prompt: `Meditative sacred backdrop inspired by Bhagavad Gita ${citation.label}: ${synthesized.keyTeaching}`,
        aspectRatio: formats.includes("reel") ? "9:16" : "4:5",
        tags: [`bg-${citation.chapter}-${citation.verse}`, `chapter-${citation.chapter}`],
      });
      visualAssetId = visual.asset.id;
      visualUrl = visual.asset.previewUrl;
      visualsGenerated += 1;
    }

    const scheduledDate = new Date(Date.now() + dayIdx * 24 * 60 * 60 * 1000).toISOString();

    for (const format of formats) {
      const draftInput = briefDraftFromVerseSource({
        projectId,
        verseId: citation.id,
        format,
        meaning: synthesized.meaning,
        keyTeaching: synthesized.keyTeaching,
      });

      const now = new Date().toISOString();
      const brief = await createContentBrief({
        id: `brief-${Date.now()}-${randomUUID().slice(0, 8)}`,
        ownerId: input.ownerId,
        projectId,
        verseId: citation.id,
        meaning: synthesized.meaning,
        keyTeaching: synthesized.keyTeaching,
        audience,
        contentGoal: synthesized.contentGoal || draftInput.contentGoal,
        format,
        hook: synthesized.hook || draftInput.hook,
        keyMessage: synthesized.keyMessage || draftInput.keyMessage,
        tone,
        createdAt: now,
        updatedAt: now,
      });

      const contentFormat = contentFormatFromBrief(brief.format) ?? format;
      const genFormat = generationFormatFromContent(contentFormat) ?? format;
      const request = generationRequestFromBrief(brief, citation, genFormat);
      let generated;
      try {
        generated = await getGenerationPort().generate(request);
      } catch (error) {
        const msg = error instanceof Error ? error.message : "AI provider unavailable";
        warnings.push(`BG ${citation.reference} (${format}): ${msg} (used verified corpus fallback)`);
        generated = await fallbackPort.generate(request);
      }
      const output = assertContentOutput(generated, genFormat);
      const body = htmlFromContentOutput(output, {
        citationLabel: citation.label,
        audienceLine: audienceLineFromBrief(brief),
      });

      const item = await createContentItem({
        id: `content-${Date.now()}-${randomUUID().slice(0, 8)}`,
        ownerId: input.ownerId,
        briefId: brief.id,
        title: titleFromGenerationInput({ brief, citation, format: contentFormat }),
        format: contentFormat,
        status: "in_review",
        pipelineStage: "review",
        reference: {
          chapter: citation.chapter,
          verseLabel: String(citation.verse),
          chapterTitle: citation.chapterNameTransliterated || citation.chapterName,
        },
        shloka: citation.sanskrit,
        transliteration: citation.transliteration ?? "",
        meaning: brief.meaning,
        keyLearning: brief.keyTeaching,
        output,
        body,
        visualAssetId,
        visualUrl,
        platforms: DEFAULT_PUBLISH_PLATFORMS,
        scheduledFor: scheduledDate,
        createdAt: now,
        updatedAt: now,
      });

      createdItems.push(item);
    }
  }

  return {
    items: createdItems,
    summary: {
      versesProcessed: targetAddresses,
      itemsCreated: createdItems.length,
      adapterUsed,
      visualsGenerated,
      warnings,
    },
  };
}

async function selectTargetAddresses(options: {
  mode: AutoProduceInput["mode"];
  chapter?: number;
  verses?: string[];
  count: number;
  coveredRefs: Set<string>;
  coveredChapters: Set<number>;
}): Promise<string[]> {
  if (options.mode === "custom") {
    const cleaned = (options.verses ?? [])
      .map((v) => v.trim())
      .filter(Boolean);
    if (cleaned.length === 0) {
      throw new ValidationError("Provide at least one verse reference (e.g. 2.47, 3.27).");
    }
    return cleaned.slice(0, 7);
  }

  if (options.mode === "chapter") {
    const ch = options.chapter ?? 2;
    const detail = await getChapterDetail(ch);
    const curated = CURATED_VERSES_BY_CHAPTER[ch] ?? [];
    const candidates = [
      ...curated.map((v) => `${ch}.${v}`),
      ...detail.verses.map((v) => v.reference),
    ];
    const unique = Array.from(new Set(candidates));
    const uncovered = unique.filter((ref) => !options.coveredRefs.has(ref));
    return (uncovered.length >= options.count ? uncovered : unique).slice(0, options.count);
  }

  // "uncovered": prioritize chapters with zero content first, then uncovered curated verses
  const chapters = await listChapters();
  const orderedChapters = [
    ...chapters.filter((c) => !options.coveredChapters.has(c.chapter)),
    ...chapters.filter((c) => options.coveredChapters.has(c.chapter)),
  ];

  const picked: string[] = [];
  for (const ch of orderedChapters) {
    if (picked.length >= options.count) break;
    const curated = CURATED_VERSES_BY_CHAPTER[ch.chapter] ?? [1];
    for (const v of curated) {
      const ref = `${ch.chapter}.${v}`;
      if (!options.coveredRefs.has(ref) && !picked.includes(ref)) {
        picked.push(ref);
        break;
      }
    }
  }

  // Fallback if all curated verses are covered
  if (picked.length < options.count) {
    for (const ch of orderedChapters) {
      if (picked.length >= options.count) break;
      const detail = await getChapterDetail(ch.chapter);
      for (const verse of detail.verses) {
        if (!options.coveredRefs.has(verse.reference) && !picked.includes(verse.reference)) {
          picked.push(verse.reference);
          if (picked.length >= options.count) break;
        }
      }
    }
  }

  return picked.slice(0, options.count);
}
