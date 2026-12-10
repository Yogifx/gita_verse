/**
 * Server-only generation adapter selection. Credentials stay in process.env
 * and are never written to ContentItem, ContentBrief, or API payloads.
 */

export type GenerationAdapterName = "deterministic" | "openai" | "gemini";

export const GEMINI_TEXT_MODELS = [
  { id: "gemini-4-hydrogen", label: "Gemini 4 Hydrogen (Recommended · Balanced)" },
  { id: "gemini-3.5-flash-lite", label: "Gemini 3.5 Flash-Lite (Fastest · High Capacity)" },
  { id: "gemini-3.1-flash-lite", label: "Gemini 3.1 Flash-Lite (Lightweight · High Throughput)" },
  { id: "gemini-4-neon", label: "Gemini 4 Neon (Frontier Reasoning)" },
] as const;

export const GEMINI_IMAGE_MODELS = [
  { id: "gemini-nano-banana-2.1", label: "Nano Banana 2.1 (High-Efficiency Visuals)" },
  { id: "gemini-nano-banana-3", label: "Nano Banana 3 (Paid · Pro Precision)" },
  { id: "gemini-3.1-flash-lite-image", label: "Nano Banana 2 Lite (Ultra-Fast)" },
] as const;

export function readGeminiApiKey(): string | undefined {
  const key = process.env.GEMINI_API_KEY?.trim() || process.env.GOOGLE_API_KEY?.trim();
  return key || undefined;
}

export function readGeminiModel(): string {
  const configured = process.env.GEMINI_MODEL?.trim();
  if (!configured || /^gemini-(1\.5|2\.0|2\.5)-/i.test(configured)) {
    return "gemini-4-hydrogen";
  }
  return configured;
}

export function readGeminiImageModel(): string {
  const configured = process.env.GEMINI_IMAGE_MODEL?.trim();
  if (!configured || /^gemini-2\./i.test(configured)) {
    return "gemini-nano-banana-2.1";
  }
  return configured;
}

export function readOpenAiApiKey(): string | undefined {
  const key = process.env.OPENAI_API_KEY?.trim();
  return key || undefined;
}

export function readGenerationAdapter(): GenerationAdapterName {
  const raw = process.env.GENERATION_ADAPTER?.trim().toLowerCase();
  if (raw === "gemini") return "gemini";
  if (raw === "openai") return "openai";
  if (raw === "deterministic") return "deterministic";

  if (readGeminiApiKey()) return "gemini";
  if (readOpenAiApiKey()) return "openai";
  return "deterministic";
}

export type AiProviderStatus = {
  activeAdapter: GenerationAdapterName;
  geminiConfigured: boolean;
  openaiConfigured: boolean;
  geminiModel: string;
  geminiImageModel: string;
  note: string;
};

export function getAiProviderStatus(): AiProviderStatus {
  const activeAdapter = readGenerationAdapter();
  const geminiConfigured = Boolean(readGeminiApiKey());
  const openaiConfigured = Boolean(readOpenAiApiKey());

  let note =
    "Running in deterministic corpus mode (no API key required). Add your Gemini API key in Settings to enable Gemini 4 synthesis and Nano Banana background visuals.";
  if (activeAdapter === "gemini") {
    note = geminiConfigured
      ? `Google Gemini active (${readGeminiModel()} + ${readGeminiImageModel()}). Ready for AI content synthesis and visual generation.`
      : "GENERATION_ADAPTER is set to gemini, but GEMINI_API_KEY is missing. Add it in Settings.";
  } else if (activeAdapter === "openai") {
    note = openaiConfigured
      ? "OpenAI active (gpt-4o-mini)."
      : "GENERATION_ADAPTER is set to openai, but OPENAI_API_KEY is missing.";
  }

  return {
    activeAdapter,
    geminiConfigured,
    openaiConfigured,
    geminiModel: readGeminiModel(),
    geminiImageModel: readGeminiImageModel(),
    note,
  };
}
