import { randomUUID } from "node:crypto";
import {
  DEFAULT_PUBLISH_PLATFORMS,
  hashtagsForItem,
} from "@/features/studio/lib/creation-status";
import { resolveStudioProjectId } from "@/features/studio/lib/verse-create";
import {
  assertContentOutput,
  htmlFromContentOutput,
} from "@/features/content/lib/content-output";
import type { GenerationRequest } from "@/features/content/lib/brief-generation";
import { readGenerationAdapter } from "@/lib/ai/generation-env";
import { getGenerationPort } from "@/server/content/generation-port";
import {
  generateAndStoreVisual,
  type GeneratedVisualResult,
} from "@/server/media/visual-generator";
import { ValidationError } from "@/server/persistence/errors";
import { createContentBrief } from "@/server/repositories/briefs.repository";
import { createContentItem } from "@/server/repositories/content.repository";
import { getVerseCitationByAddress } from "@/server/repositories/knowledge.repository";
import { listProjects } from "@/server/repositories/projects.repository";
import type { ContentItem } from "@/types/content";
import type { ContentOutput } from "@/types/content-output";

export type AnnouncementResult = {
  items: ContentItem[];
  visuals: GeneratedVisualResult[];
  adapterUsed: string;
  socialCaptions: {
    instagram: string;
    linkedin: string;
    youtubeShorts: string;
    facebook: string;
    xThreads: string;
  };
};

export async function createLaunchAnnouncementPack(options: {
  ownerId: string;
  projectId?: string;
}): Promise<AnnouncementResult> {
  const projects = await listProjects(options.ownerId);
  const projectId = options.projectId?.trim() || resolveStudioProjectId(projects);
  if (!projectId) {
    throw new ValidationError("Create a Knowledge Project before generating the announcement.");
  }

  const citation = await getVerseCitationByAddress("2.47");
  const adapterUsed = readGenerationAdapter();
  const now = new Date().toISOString();

  // Generate 2 art-directed visuals using the Creative Designer prompt improviser
  const squareVisual = await generateAndStoreVisual({
    ownerId: options.ownerId,
    name: "GitaVerse Launch · Sanctum Dawn (4:5)",
    prompt:
      "GitaVerse brand announcement backdrop: an ancient temple sanctum at quiet blue-hour dawn, a single glowing brass oil lamp casting warm antique gold light across dark indigo stone, symbolizing timeless clarity emerging out of modern noise",
    aspectRatio: "4:5",
    themeMood: "Reverent luxury editorial launch · Deep Indigo & Antique Gold",
    tags: ["launch", "announcement", "gitaverse"],
  });

  const reelVisual = await generateAndStoreVisual({
    ownerId: options.ownerId,
    name: "GitaVerse Launch · Cosmic Stillness (9:16)",
    prompt:
      "GitaVerse vertical launch backdrop: deep midnight indigo sky reflected in still temple water with a delicate golden lotus silhouette and warm rising dawn rays near the lower third",
    aspectRatio: "9:16",
    themeMood: "Contemplative vertical reel aesthetic · Deep Indigo & Gold",
    tags: ["launch", "announcement", "reel"],
  });

  const briefSpecs: Array<{
    format: "post" | "carousel" | "reel";
    title: string;
    hook: string;
    keyMessage: string;
    keyTeaching: string;
    meaning: string;
    contentGoal: string;
    visual: GeneratedVisualResult;
  }> = [
    {
      format: "post",
      title: "Introducing GitaVerse: Ancient Wisdom. Modern Life.",
      hook: "Modern life is loud. Timeless clarity doesn't have to be.",
      keyMessage:
        "Introducing GitaVerse — translating the Shrimad Bhagavad Gita into calm, practical wisdom for everyday decisions.",
      keyTeaching:
        "Focus deeply on the action in front of you; release the anxiety of outcomes you cannot control (BG 2.47).",
      meaning:
        "GitaVerse bridges authentic Sanskrit scripture with modern clarity — never loud, never cluttered, always grounded in verified verses.",
      contentGoal:
        "Announce the launch of GitaVerse across Instagram, LinkedIn, and Facebook and invite seekers into daily practical contemplation.",
      visual: squareVisual,
    },
    {
      format: "carousel",
      title: "Welcome to GitaVerse · Why We Built This",
      hook: "Why does a 5,000-year-old dialogue feel more urgent today than ever?",
      keyMessage:
        "A 5-slide launch introduction to GitaVerse: Ancient Wisdom, Modern Life, Practical Living.",
      keyTeaching:
        "Clarity begins when we replace endless noise with one verified verse and one grounded action each day.",
      meaning:
        "Every GitaVerse edition pairs verified Devanagari & IAST scripture with calm visual design and real-life reflection.",
      contentGoal:
        "Introduce GitaVerse's mission, editorial standards, and first foundational verse (Bhagavad Gita 2.47).",
      visual: squareVisual,
    },
    {
      format: "reel",
      title: "GitaVerse Launch Film · One Verse a Day",
      hook: "You weren't meant to carry tomorrow's anxiety while doing today's work.",
      keyMessage:
        "Meet GitaVerse — a quiet sanctuary translating the Bhagavad Gita for modern life.",
      keyTeaching:
        "Your right is to the work alone, never to its fruits — return to presence (BG 2.47).",
      meaning:
        "GitaVerse brings authentic Sanskrit verses into calm daily reels, visual carousels, and mindful guides.",
      contentGoal:
        "Inspire viewers on Instagram Reels, YouTube Shorts, and Facebook to follow GitaVerse for daily grounded wisdom.",
      visual: reelVisual,
    },
  ];

  const createdItems: ContentItem[] = [];

  for (const spec of briefSpecs) {
    const brief = await createContentBrief({
      id: `brief-${Date.now()}-${randomUUID().slice(0, 8)}`,
      ownerId: options.ownerId,
      projectId,
      verseId: citation.id,
      meaning: spec.meaning,
      keyTeaching: spec.keyTeaching,
      audience: "general_audience",
      contentGoal: spec.contentGoal,
      format: spec.format,
      hook: spec.hook,
      keyMessage: spec.keyMessage,
      tone: "reflective",
      createdAt: now,
      updatedAt: now,
    });

    const request: GenerationRequest = {
      format: spec.format,
      hook: spec.hook,
      keyMessage: spec.keyMessage,
      keyTeaching: spec.keyTeaching,
      meaning: spec.meaning,
      contentGoal: spec.contentGoal,
      citation: {
        verseId: citation.id,
        label: citation.label,
        reference: citation.reference,
        chapter: citation.chapter,
        verse: citation.verse,
      },
    };

    let output: ContentOutput;
    try {
      const generated = await getGenerationPort().generate(request);
      output = assertContentOutput(generated, spec.format);
    } catch {
      output = buildAnnouncementFallback(spec.format, citation.label);
    }

    const body = htmlFromContentOutput(output, {
      citationLabel: citation.label,
      audienceLine: "Launch Announcement · Reflective Editorial",
    });

    const item = await createContentItem({
      id: `content-${Date.now()}-${randomUUID().slice(0, 8)}`,
      ownerId: options.ownerId,
      briefId: brief.id,
      title: spec.title,
      format: spec.format,
      status: "in_review",
      pipelineStage: "review",
      reference: {
        chapter: citation.chapter,
        verseLabel: String(citation.verse),
        chapterTitle: citation.chapterNameTransliterated || citation.chapterName,
      },
      shloka: citation.sanskrit,
      transliteration: citation.transliteration ?? "",
      meaning: spec.meaning,
      keyLearning: spec.keyTeaching,
      output,
      body,
      visualAssetId: spec.visual.asset.id,
      visualUrl: spec.visual.asset.previewUrl,
      platforms: DEFAULT_PUBLISH_PLATFORMS,
      scheduledFor: now,
      createdAt: now,
      updatedAt: now,
    });

    createdItems.push(item);
  }

  const tags = hashtagsForItem(createdItems[0]);

  return {
    items: createdItems,
    visuals: [squareVisual, reelVisual],
    adapterUsed,
    socialCaptions: {
      instagram: [
        "Modern life is loud. Timeless clarity doesn't have to be.",
        "",
        "Welcome to GitaVerse — a quiet sanctuary translating the Shrimad Bhagavad Gita into practical, grounded wisdom for everyday life.",
        "",
        "Every post is anchored in verified Sanskrit scripture, distilled without noise, and crafted to help you pause, reflect, and act with steadiness.",
        "",
        `We begin with the cornerstone of Karma Yoga (BG 2.47): give yourself fully to the work in front of you, and release your grip on the outcome.`,
        "",
        "Follow along for daily verses, visual carousels, and calm reflections.",
        "",
        `${tags} #AncientWisdom #ModernLife #MindfulLiving`,
      ].join("\n"),
      linkedin: [
        "We're launching GitaVerse — Ancient Wisdom. Modern Life. Practical Living.",
        "",
        "Most modern content competes for your attention with urgency and noise. Yet the sharpest clarity for leadership, focus, and resilience was spoken thousands of years ago on a quiet battlefield.",
        "",
        "GitaVerse translates verified teachings of the Shrimad Bhagavad Gita into structured reflections, editorial visual essays, and calm daily practices for builders, students, and thinkers.",
        "",
        "Our first chapter starts with Bhagavad Gita 2.47: commit completely to excellence in your work, without letting attachment to the result cloud your judgment.",
        "",
        "Follow GitaVerse for weekly deep-dives and daily contemplative notes.",
        "",
        "#GitaVerse #BhagavadGita #Leadership #Mindfulness #KarmaYoga",
      ].join("\n"),
      youtubeShorts: [
        "You weren't meant to carry tomorrow's anxiety while doing today's work.",
        "",
        "Welcome to GitaVerse — one verified Bhagavad Gita teaching every day, translated for real modern life.",
        "",
        "Subscribe and start today with Chapter 2, Verse 47.",
        "",
        "#BhagavadGita #GitaVerse #Shorts #KarmaYoga #InnerPeace",
      ].join("\n"),
      facebook: [
        "Introducing GitaVerse: Ancient Wisdom. Modern Life. Practical Living.",
        "",
        "Each day we share one verified verse from the Shrimad Bhagavad Gita — with clear meaning, practical application, and peaceful visual storytelling you can carry into work, family, and quiet moments.",
        "",
        "Follow our page to receive daily reflections starting with Bhagavad Gita 2.47.",
        "",
        `${tags} #SpiritualGrowth #DailyWisdom`,
      ].join("\n"),
      xThreads: [
        "Modern life is loud. Timeless clarity doesn't have to be.",
        "",
        "Introducing GitaVerse — daily verified wisdom from the Bhagavad Gita, translated for calm focus and practical living.",
        "",
        "Starting at BG 2.47: commit to the work, release the outcome.",
        "",
        "#GitaVerse #BhagavadGita #KarmaYoga",
      ].join("\n"),
    },
  };
}

function buildAnnouncementFallback(
  format: "post" | "carousel" | "reel",
  citationLabel: string,
): ContentOutput {
  if (format === "carousel") {
    return {
      format: "carousel",
      slides: [
        {
          role: "cover",
          headline: "Introducing GitaVerse",
          body: "Ancient Wisdom. Modern Life. Practical Living.",
          visualDirection: "Quiet sanctum dawn backdrop in Deep Indigo & Antique Gold.",
        },
        {
          role: "content",
          headline: "Why We Built This",
          body: "The modern feed is endless noise. We wanted a calm sanctuary grounded in verified Shrimad Bhagavad Gita scripture.",
          visualDirection: "Generous negative space, subtle brass diya ambient glow.",
        },
        {
          role: "content",
          headline: "Rooted in Authenticity",
          body: "Every verse preserves Devanagari Sanskrit and IAST alongside clear, practical meaning for everyday decisions.",
          visualDirection: "Editorial serif hierarchy with warm ivory typography.",
        },
        {
          role: "content",
          headline: `Where We Begin · ${citationLabel}`,
          body: "Focus fully on the quality of your action — release your anxious grip on outcomes you cannot control.",
          visualDirection: "Golden accent divider above concise takeaway.",
        },
        {
          role: "close",
          headline: "Walk With Us Daily",
          body: "One verified verse. One calm reflection. Every single day.",
          visualDirection: "Subtle lotus watermark and clean footer.",
          cta: "Save & follow @gitaverse.studio as we begin Chapter by Chapter.",
        },
      ],
    };
  }

  if (format === "reel") {
    return {
      format: "reel",
      hook: "You weren't meant to carry tomorrow's anxiety while doing today's work.",
      scenes: [
        {
          onScreenText: "Modern life is loud.",
          voiceover: "Every scroll asks for your urgency — yet leaves you with less clarity.",
          visualDirection: "Slow push-in on dark indigo stillness with a faint warm lamp light.",
        },
        {
          onScreenText: "Welcome to GitaVerse.",
          voiceover:
            "That's why we created GitaVerse: timeless teachings from the Shrimad Bhagavad Gita, translated for modern living.",
          visualDirection: "Smooth crossfade to golden Sanskrit typography overlay.",
        },
        {
          onScreenText: "One verified verse a day.",
          voiceover:
            "Starting with Chapter 2, Verse 47: commit deeply to your effort, and release your grip on the fruit.",
          visualDirection: "Calm dawn horizon over quiet temple silhouette.",
        },
      ],
      closing: "Ancient wisdom. Practical living. One quiet minute a day.",
      cta: "Follow @gitaverse.studio to begin the journey.",
    };
  }

  return {
    format: "post",
    headline: "Modern life is loud. Timeless clarity doesn't have to be.",
    keyMessage: "Introducing GitaVerse — Ancient Wisdom. Modern Life. Practical Living.",
    body: "GitaVerse translates verified teachings of the Shrimad Bhagavad Gita into calm, practical reflections for work, mindset, and daily decisions.\n\nWe begin with Bhagavad Gita 2.47: give yourself fully to the action in front of you, and let go of the outcome.",
    visualDirection: "Deep Indigo sanctum dawn backdrop with warm Antique Gold framing.",
    cta: "Follow @gitaverse.studio & save this post to start the journey.",
  };
}
