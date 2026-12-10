/**
 * Google Gemini generation adapter using the official @google/genai SDK
 * and Interactions API (`client.interactions.create`).
 *
 * Supports:
 * 1) Structured ContentOutput generation (GenerationPort) via gemini-4-hydrogen
 * 2) Verse-to-Brief synthesis (hook, meaning, keyTeaching, contentGoal)
 * 3) Background visual generation via Nano Banana (gemini-nano-banana-2.1 / 3)
 * 4) Live connection verification from Settings
 */

import { GoogleGenAI } from "@google/genai";
import type { GenerationRequest } from "@/features/content/lib/brief-generation";
import { assertContentOutput } from "@/features/content/lib/content-output";
import { GenerationProviderError } from "@/lib/ai/generation-error";
import {
  readGeminiApiKey,
  readGeminiImageModel,
  readGeminiModel,
} from "@/lib/ai/generation-env";
import { parseProviderJson } from "@/lib/ai/openai-generation";
import type { BriefAudience, BriefFormat, BriefTone } from "@/types/brief";
import type { ContentOutput } from "@/types/content";
import type { VerseCitation } from "@/types/knowledge";

export type GeminiGenerationPort = {
  generate(request: GenerationRequest): Promise<ContentOutput>;
};

export type SynthesizedBriefFields = {
  meaning: string;
  keyTeaching: string;
  hook: string;
  keyMessage: string;
  contentGoal: string;
};

function createClient(apiKey: string, apiVersion?: string): GoogleGenAI {
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      timeout: 25_000,
      ...(apiVersion ? { apiVersion } : {}),
    },
  });
}

export function createGeminiGenerationPort(): GeminiGenerationPort {
  return {
    async generate(request) {
      const apiKey = readGeminiApiKey();
      if (!apiKey) {
        throw new GenerationProviderError(
          "The Google Gemini adapter is selected, but GEMINI_API_KEY is not configured.",
          "missing_key",
        );
      }

      const text = await callGeminiInteractionJson({
        apiKey,
        model: readGeminiModel(),
        systemInstruction: buildContentSystemPrompt(request.format),
        userPrompt: buildContentUserPrompt(request),
        schema: jsonSchemaForFormat(request.format),
      });

      const parsed = parseProviderJson(stripJsonFences(text));
      return assertContentOutput(parsed, request.format);
    },
  };
}

export async function synthesizeBriefWithGemini(options: {
  citation: VerseCitation;
  format: Extract<BriefFormat, "reel" | "carousel" | "post">;
  audience: BriefAudience;
  tone: BriefTone;
}): Promise<SynthesizedBriefFields> {
  const apiKey = readGeminiApiKey();
  if (!apiKey) {
    return synthesizeBriefDeterministic(options.citation);
  }

  const systemInstruction = [
    "You are GitaVerse Studio's editorial strategist.",
    "Given a verified Shrimad Bhagavad Gita verse (Sanskrit, IAST, and public-domain English translation),",
    "distill an authentic, calm, practical modern teaching without distorting or inventing scripture.",
    "Tone should feel like a refined luxury coffee-table editorial brand: clear, timeless, never loud or clickbait.",
    "Return JSON only with keys: meaning, keyTeaching, hook, keyMessage, contentGoal.",
  ].join(" ");

  const userPrompt = JSON.stringify({
    verse: options.citation.label,
    chapterName: options.citation.chapterNameTransliterated,
    sanskrit: options.citation.sanskrit,
    transliteration: options.citation.transliteration ?? "",
    verifiedTranslation: options.citation.translation ?? "",
    format: options.format,
    audience: options.audience,
    tone: options.tone,
    constraints: {
      meaning: "2-3 clear modern sentences faithful to the verified translation.",
      keyTeaching: "1 concise practical principle for daily life.",
      hook: "1 scroll-stopping opening line under 90 characters, dignified and thought-provoking.",
      keyMessage: "1 core takeaway sentence (under 140 characters).",
      contentGoal: "1 sentence describing what the reader/viewer should feel or practice.",
    },
  });

  const text = await callGeminiInteractionJson({
    apiKey,
    model: readGeminiModel(),
    systemInstruction,
    userPrompt,
    schema: {
      type: "object",
      properties: {
        meaning: { type: "string" },
        keyTeaching: { type: "string" },
        hook: { type: "string" },
        keyMessage: { type: "string" },
        contentGoal: { type: "string" },
      },
      required: ["meaning", "keyTeaching", "hook", "keyMessage", "contentGoal"],
    },
  });

  const parsed = parseProviderJson(stripJsonFences(text)) as Partial<SynthesizedBriefFields>;
  const fallback = synthesizeBriefDeterministic(options.citation);

  return {
    meaning: cleanField(parsed.meaning) || fallback.meaning,
    keyTeaching: cleanField(parsed.keyTeaching) || fallback.keyTeaching,
    hook: cleanField(parsed.hook) || fallback.hook,
    keyMessage: cleanField(parsed.keyMessage) || fallback.keyMessage,
    contentGoal: cleanField(parsed.contentGoal) || fallback.contentGoal,
  };
}

export function synthesizeBriefDeterministic(citation: VerseCitation): SynthesizedBriefFields {
  const translation = (citation.translation ?? "").trim();
  const baseMeaning =
    translation ||
    `Reflection grounded in ${citation.label} (${citation.chapterNameTransliterated}).`;

  const firstSentence = extractFirstSentence(baseMeaning);
  const hook =
    firstSentence.length > 96
      ? `${firstSentence.slice(0, 93).trim()}…`
      : firstSentence || `Wisdom from ${citation.label}`;

  const keyTeaching =
    translation.length > firstSentence.length + 12
      ? translation.slice(firstSentence.length).trim()
      : firstSentence || baseMeaning;

  return {
    meaning: baseMeaning,
    keyTeaching: keyTeaching || baseMeaning,
    hook,
    keyMessage: firstSentence || baseMeaning,
    contentGoal: `Help the audience apply the timeless teaching of ${citation.label} to calm daily decision-making.`,
  };
}

export type TtsVoiceName = "charon" | "achernar" | "kore" | "aoede";

export async function generateVoiceoverWithGemini(options: {
  script: string;
  voice?: TtsVoiceName;
}): Promise<{ buffer: Buffer; mimeType: string; ext: string }> {
  const apiKey = readGeminiApiKey();
  if (!apiKey) {
    throw new GenerationProviderError(
      "GEMINI_API_KEY is required for TTS voiceover generation.",
      "missing_key",
    );
  }

  const ai = createClient(apiKey, "v1beta");
  const voice = options.voice ?? "charon";
  const ttsModels = ["gemini-3.8-flash-tts", "gemini-3.8-flash-lite-tts"] as const;
  let lastError: unknown;

  for (const model of ttsModels) {
    try {
      const interaction = await ai.interactions.create(
        {
          model,
          input: `Read calmly, warmly, and clearly as a meditative spiritual educator:\n\n${options.script}`,
          response_modalities: ["audio"],
          generation_config: {
            speech_config: [{ voice, language: "en-US" }],
          },
          store: false,
        },
        { timeout_ms: 30_000, maxRetries: 0 },
      );

      const outputAudio = interaction.output_audio;
      if (outputAudio?.data) {
        const mimeType = outputAudio.mime_type || "audio/wav";
        return {
          buffer: Buffer.from(outputAudio.data, "base64"),
          mimeType,
          ext: audioExtFromMime(mimeType),
        };
      }

      for (const step of interaction.steps ?? []) {
        if (step.type === "model_output" && Array.isArray(step.content)) {
          for (const content of step.content) {
            if (content.type === "audio" && content.data) {
              const mimeType = content.mime_type || "audio/wav";
              return {
                buffer: Buffer.from(content.data, "base64"),
                mimeType,
                ext: audioExtFromMime(mimeType),
              };
            }
          }
        }
      }

      lastError = new GenerationProviderError(
        "Gemini TTS did not return an audio payload.",
        "invalid_response",
      );
    } catch (error) {
      lastError = error;
      if (!isTransientCapacityError(error)) {
        throw mapSdkError(error, "Could not generate TTS voiceover.");
      }
    }
  }

  throw mapSdkError(lastError, "Could not generate TTS voiceover.");
}

function audioExtFromMime(mimeType: string): string {
  if (mimeType.includes("mp3") || mimeType.includes("mpeg")) return "mp3";
  if (mimeType.includes("ogg")) return "ogg";
  return "wav";
}

export type ImprovisedVisualBrief = {
  artDirectedPrompt: string;
  conceptTitle: string;
  colorMood: string;
  compositionNotes: string;
};

/**
 * Acts as GitaVerse's Senior Creative Art Director (GCIS + GDCE).
 * Transforms a simple concept or verse teaching into an editorial,
 * composition-aware image generation prompt designed for typography overlay.
 */
export async function improviseVisualPromptWithGemini(options: {
  concept: string;
  aspectRatio: "1:1" | "4:5" | "9:16";
  themeMood?: string;
}): Promise<ImprovisedVisualBrief> {
  const fallback = buildDesignerFallbackPrompt(options.concept, options.aspectRatio);
  const apiKey = readGeminiApiKey();
  if (!apiKey) return fallback;

  const systemInstruction = [
    "You are GitaVerse Studio's Senior Creative Art Director & Visual Designer.",
    "Your signature aesthetic blends Indian cosmic miniature art, National Geographic stillness, and luxury editorial dark mode.",
    "Brand palette: Cosmic Midnight Indigo (#050B18), Royal Navy (#102247), Ivory (#F8F5EF), Champagne & Antique Gold (#F7D273 / #C8A24B).",
    "Given a Bhagavad Gita concept or verse theme, improvise a bespoke, atmospheric visual plate prompt for an AI image/video model.",
    "CRITICAL ART DIRECTION RULES:",
    "1. Frame a deep midnight cosmic indigo sky with faint stars, a distant soft golden nebula in the upper-right, and sculpted indigo twilight clouds along the lower half.",
    "2. Place a subtle glowing antique-gold sacred mandala halo softly behind the upper-center to reserve calm uncluttered negative space for overlaid Sanskrit & English typography.",
    "3. In the lower-right foreground, compose a serene, meditative golden rim-lit subject matching the theme — e.g., Shri Krishna calmly playing the bansuri flute emerging softly from cosmic mist (for Krishna/shloka/devotional/launch concepts), or a glowing golden lotus/brass diya in still temple water.",
    "4. Add delicate sweeping golden stardust light ribbons and drifting bokeh embers.",
    "5. STRICTLY NEVER generate any text, Sanskrit letters, Om glyphs, words, logos, or watermarks inside the image — GitaVerse composites crystal-sharp typography over the plate afterward.",
    "6. Tailor framing precisely to the requested aspect ratio.",
    "Return valid JSON only.",
  ].join(" ");

  const userPrompt = JSON.stringify({
    concept: options.concept,
    aspectRatio: options.aspectRatio,
    themeMood: options.themeMood || "Cosmic Midnight Indigo, Sacred Gold Mandala & Serene Chiaroscuro",
  });

  try {
    const raw = await callGeminiInteractionJson({
      apiKey,
      model: readGeminiModel(),
      systemInstruction,
      userPrompt,
      schema: {
        type: "object",
        properties: {
          artDirectedPrompt: { type: "string" },
          conceptTitle: { type: "string" },
          colorMood: { type: "string" },
          compositionNotes: { type: "string" },
        },
        required: ["artDirectedPrompt", "conceptTitle", "colorMood", "compositionNotes"],
      },
    });
    const parsed = parseProviderJson(stripJsonFences(raw)) as Partial<ImprovisedVisualBrief>;
    return {
      artDirectedPrompt: cleanField(parsed.artDirectedPrompt) || fallback.artDirectedPrompt,
      conceptTitle: cleanField(parsed.conceptTitle) || fallback.conceptTitle,
      colorMood: cleanField(parsed.colorMood) || fallback.colorMood,
      compositionNotes: cleanField(parsed.compositionNotes) || fallback.compositionNotes,
    };
  } catch {
    return fallback;
  }
}

function buildDesignerFallbackPrompt(
  concept: string,
  aspectRatio: "1:1" | "4:5" | "9:16",
): ImprovisedVisualBrief {
  return {
    conceptTitle: "Cosmic Krishna Sanctuary & Sacred Mandala",
    colorMood: "Cosmic Indigo (#050B18), Royal Navy (#142845), Champagne Gold (#F7D273)",
    compositionNotes: `Upper-center golden mandala negative space for crisp Sanskrit + English typography; serene lower-right Krishna flute silhouette framed for ${aspectRatio}.`,
    artDirectedPrompt: `Ultra-refined cosmic spiritual editorial artwork inspired by "${concept}". Deep midnight indigo cosmos with faint golden nebula light in the upper right, sculpted dark indigo clouds below, a faint glowing antique-gold sacred geometry mandala aura behind the upper-center negative space, delicate drifting golden stardust particles and curved light ribbons, and in the lower-right foreground a serene, peaceful chiaroscuro silhouette of Shri Krishna wearing a subtle peacock feather crown playing the bansuri flute softly rim-lit in warm gold. Vast uncluttered dark space across the middle for text overlay, painterly Indian heritage meets modern luxury editorial realism, strictly zero text, zero letters, zero Sanskrit characters, no logos, no watermarks, aspect ratio ${aspectRatio}.`,
  };
}

export async function generateBackgroundImageWithGemini(options: {
  prompt: string;
  aspectRatio: "1:1" | "4:5" | "9:16";
}): Promise<{ buffer: Buffer; mimeType: string; ext: string; modelUsed: string }> {
  const apiKey = readGeminiApiKey();
  if (!apiKey) {
    throw new GenerationProviderError(
      "GEMINI_API_KEY is required for AI image generation.",
      "missing_key",
    );
  }

  const ai = createClient(apiKey, "v1beta");
  const candidateImageModels = Array.from(
    new Set([
      readGeminiImageModel(),
      "gemini-nano-banana-2.1",
      "gemini-3.1-flash-lite-image",
      "gemini-nano-banana-3",
    ]),
  );

  const safePrompt = `${options.prompt} Keep generous quiet dark negative space in the center for editorial typography overlay. Strictly no text, no letters, no symbols with words, no watermarks.`;
  let lastError: unknown;

  for (const model of candidateImageModels) {
    try {
      const interaction = await ai.interactions.create(
        {
          model,
          response_modalities: ["image"],
          input: safePrompt,
          response_format: {
            type: "image",
            mime_type: "image/png",
            aspect_ratio: options.aspectRatio,
          },
          store: false,
        },
        { timeout_ms: 45_000, maxRetries: 0 },
      );

      const outputImage = interaction.output_image;
      if (outputImage?.data) {
        const mimeType = outputImage.mime_type || "image/png";
        return {
          buffer: Buffer.from(outputImage.data, "base64"),
          mimeType,
          ext: extFromMime(mimeType),
          modelUsed: model,
        };
      }

      for (const step of interaction.steps ?? []) {
        if (step.type === "model_output" && Array.isArray(step.content)) {
          for (const content of step.content) {
            if (content.type === "image" && content.data) {
              const mimeType = content.mime_type || "image/png";
              return {
                buffer: Buffer.from(content.data, "base64"),
                mimeType,
                ext: extFromMime(mimeType),
                modelUsed: model,
              };
            }
          }
        }
      }

      lastError = new GenerationProviderError(
        "Gemini did not return an image payload for this model/tier.",
        "invalid_response",
      );
    } catch (error) {
      lastError = error;
      if (!isTransientCapacityError(error)) {
        throw mapSdkError(error, "Could not reach Gemini image generation.");
      }
    }
  }

  throw mapSdkError(lastError, "Could not reach Gemini image generation.");
}

const FALLBACK_TEXT_MODELS = [
  "gemini-3.5-flash-lite",
  "gemini-3.1-flash-lite",
  "gemini-4-hydrogen",
] as const;

function candidateModelsFor(primary: string): string[] {
  return Array.from(new Set([primary, ...FALLBACK_TEXT_MODELS]));
}

function isTransientCapacityError(error: unknown): boolean {
  if (error instanceof GenerationProviderError) {
    return error.code === "unavailable" || error.code === "rate_limited" || error.code === "network";
  }
  const msg = (error instanceof Error ? error.message : String(error)).toLowerCase();
  return (
    msg.includes("503") ||
    msg.includes("429") ||
    msg.includes("404") ||
    msg.includes("not found") ||
    msg.includes("high demand") ||
    msg.includes("unavailable") ||
    msg.includes("overloaded") ||
    msg.includes("rate") ||
    msg.includes("quota")
  );
}

export async function testGeminiConnection(): Promise<{ ok: boolean; model: string; reply: string }> {
  const apiKey = readGeminiApiKey();
  if (!apiKey) {
    throw new GenerationProviderError("GEMINI_API_KEY is not configured.", "missing_key");
  }
  const primary = readGeminiModel();
  const ai = createClient(apiKey);
  let lastError: unknown;

  for (const model of candidateModelsFor(primary)) {
    try {
      const interaction = await ai.interactions.create(
        {
          model,
          input: "Reply with the exact word: READY",
          store: false,
        },
        { timeout_ms: 15_000, maxRetries: 0 },
      );
      const reply = (interaction.output_text ?? "").trim();
      return { ok: Boolean(reply), model, reply: reply || "READY" };
    } catch (error) {
      lastError = error;
      if (!isTransientCapacityError(error)) {
        throw mapSdkError(error, "Gemini connection test failed.");
      }
    }
  }
  throw mapSdkError(lastError, "Gemini connection test failed.");
}

async function callGeminiInteractionJson(options: {
  apiKey: string;
  model: string;
  systemInstruction: string;
  userPrompt: string;
  schema: Record<string, unknown>;
}): Promise<string> {
  const ai = createClient(options.apiKey);
  const candidates = candidateModelsFor(options.model);
  let lastError: unknown;

  for (const model of candidates) {
    try {
      const interaction = await ai.interactions.create(
        {
          model,
          system_instruction: options.systemInstruction,
          input: options.userPrompt,
          response_format: {
            type: "text",
            mime_type: "application/json",
            schema: options.schema,
          },
          store: false,
        },
        { timeout_ms: 18_000, maxRetries: 0 },
      );

      const text = (interaction.output_text ?? "").trim();
      if (text) {
        return text;
      }
      lastError = new GenerationProviderError(
        "The Gemini provider returned empty text content.",
        "invalid_response",
      );
    } catch (error) {
      lastError = error;
      if (!isTransientCapacityError(error)) {
        throw mapSdkError(error, "The Gemini generation provider could not be reached.");
      }
    }
  }

  throw mapSdkError(lastError, "The Gemini generation provider could not be reached.");
}

function mapSdkError(error: unknown, fallbackMessage: string): GenerationProviderError {
  if (error instanceof GenerationProviderError) return error;
  const message = error instanceof Error ? error.message : fallbackMessage;
  const lower = message.toLowerCase();
  if (lower.includes("401") || lower.includes("403") || lower.includes("api key") || lower.includes("permission")) {
    return new GenerationProviderError("The Gemini API key was rejected or lacks permission for this model.", "unauthorized");
  }
  if (lower.includes("429") || lower.includes("quota") || lower.includes("rate")) {
    return new GenerationProviderError("Gemini API rate limit or quota exceeded. Try again shortly.", "rate_limited");
  }
  return new GenerationProviderError(message || fallbackMessage, "unavailable");
}

function extFromMime(mimeType: string): string {
  if (mimeType.includes("jpeg") || mimeType.includes("jpg")) return "jpg";
  if (mimeType.includes("webp")) return "webp";
  return "png";
}

function stripJsonFences(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.startsWith("```")) {
    return trimmed
      .replace(/^```(?:json)?\s*/i, "")
      .replace(/\s*```$/, "")
      .trim();
  }
  return trimmed;
}

function cleanField(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function extractFirstSentence(text: string): string {
  const match = /^[^.!?]+[.!?]?/.exec(text.trim());
  return (match?.[0] ?? text).trim();
}

function buildContentSystemPrompt(format: GenerationRequest["format"]): string {
  return [
    "You are the GitaVerse Studio Creative Team (Editorial Director, Spiritual Scholar, Storytelling Lead, and Motion Director).",
    `Generate a refined, production-ready ContentOutput in JSON format. The format must be "${format}".`,
    "Use the supplied brief as creative direction and preserve the supplied citation identity exactly.",
    "Never invent or alter Sanskrit verses. Keep copy concise, editorial, calm, and actionable for modern life.",
    "Return valid JSON only.",
  ].join(" ");
}

function buildContentUserPrompt(request: GenerationRequest): string {
  return JSON.stringify({
    format: request.format,
    hook: request.hook,
    keyMessage: request.keyMessage,
    keyTeaching: request.keyTeaching,
    meaning: request.meaning,
    contentGoal: request.contentGoal,
    citation: request.citation,
  });
}

function jsonSchemaForFormat(format: GenerationRequest["format"]): Record<string, unknown> {
  if (format === "reel") {
    return {
      type: "object",
      properties: {
        format: { type: "string", enum: ["reel"] },
        hook: { type: "string" },
        scenes: {
          type: "array",
          items: {
            type: "object",
            properties: {
              voiceover: { type: "string" },
              onScreenText: { type: "string" },
              visualDirection: { type: "string" },
            },
            required: ["voiceover", "onScreenText", "visualDirection"],
          },
        },
        closing: { type: "string" },
        cta: { type: "string" },
      },
      required: ["format", "hook", "scenes", "closing", "cta"],
    };
  }
  if (format === "carousel") {
    return {
      type: "object",
      properties: {
        format: { type: "string", enum: ["carousel"] },
        slides: {
          type: "array",
          items: {
            type: "object",
            properties: {
              role: { type: "string", enum: ["cover", "content", "close"] },
              headline: { type: "string" },
              body: { type: "string" },
              visualDirection: { type: "string" },
              cta: { type: "string" },
            },
            required: ["role", "headline", "body"],
          },
        },
      },
      required: ["format", "slides"],
    };
  }
  return {
    type: "object",
    properties: {
      format: { type: "string", enum: ["post"] },
      headline: { type: "string" },
      keyMessage: { type: "string" },
      body: { type: "string" },
      visualDirection: { type: "string" },
      cta: { type: "string" },
    },
    required: ["format", "headline", "body", "cta"],
  };
}
