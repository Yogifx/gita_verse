import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import type { NextRequest } from "next/server";
import { jsonError, jsonOk } from "@/lib/api/http";
import { generateVoiceoverWithGemini, type TtsVoiceName } from "@/lib/ai/gemini-generation";
import { requireUser } from "@/server/auth/session";
import { ValidationError } from "@/server/persistence/errors";
import { MEDIA_GENERATED_DIR } from "@/server/persistence/paths";
import { getContentItem, updateContentItem } from "@/server/repositories/content.repository";
import type { ContentItem } from "@/types/content";

type RouteParams = { params: Promise<{ id: string }> };

const ALLOWED_VOICES = new Set<TtsVoiceName>(["charon", "achernar", "kore", "aoede"]);

export async function POST(request: NextRequest, { params }: RouteParams) {
  try {
    const user = await requireUser();
    const { id } = await params;
    const item = await getContentItem(id, user.id);

    let body: { voice?: TtsVoiceName; customScript?: string } = {};
    try {
      body = (await request.json()) as typeof body;
    } catch {
      body = {};
    }

    const voice: TtsVoiceName =
      body.voice && ALLOWED_VOICES.has(body.voice) ? body.voice : "charon";

    const script = (body.customScript?.trim() || buildSpokenScript(item)).trim();
    if (!script) {
      throw new ValidationError("No script text available to narrate.");
    }

    const audio = await generateVoiceoverWithGemini({ script, voice });
    await mkdir(MEDIA_GENERATED_DIR, { recursive: true });
    const fileName = `voiceover-${item.id}-${Date.now()}.${audio.ext}`;
    await writeFile(path.join(MEDIA_GENERATED_DIR, fileName), audio.buffer);

    const voiceoverUrl = `/api/media/generated/${fileName}`;
    const updated = await updateContentItem(item.id, user.id, {
      voiceoverUrl,
      updatedAt: new Date().toISOString(),
    });

    return jsonOk({ item: updated, voiceoverUrl, mimeType: audio.mimeType }, { status: 201 });
  } catch (error) {
    return jsonError(error);
  }
}

function buildSpokenScript(item: ContentItem): string {
  const out = item.output;
  const verseLead = item.transliteration?.trim()
    ? `${item.transliteration.replace(/\s+/g, " ").trim()}. `
    : "";

  if (out?.format === "reel") {
    return (
      verseLead +
      [out.hook, ...out.scenes.map((s) => s.voiceover), out.closing, out.cta]
        .filter(Boolean)
        .join(" ")
    ).trim();
  }
  if (out?.format === "carousel") {
    return (
      verseLead +
      out.slides.map((s) => `${s.headline}. ${s.body}${s.cta ? ` ${s.cta}` : ""}`).join(" ")
    ).trim();
  }
  if (out?.format === "post") {
    return (
      verseLead +
      [out.headline, out.keyMessage, out.body, out.cta].filter(Boolean).join(" ")
    ).trim();
  }
  return (verseLead + [item.title, item.meaning, item.keyLearning].filter(Boolean).join(" ")).trim();
}
