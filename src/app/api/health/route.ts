import { NextResponse } from "next/server";
import { getAiProviderStatus } from "@/lib/ai/generation-env";
import { getCorpusIndex } from "@/server/knowledge/corpus";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const corpus = getCorpusIndex();
    const ai = getAiProviderStatus();
    return NextResponse.json({
      ok: true,
      service: "gitaverse-studio",
      chapters: corpus.corpus.chapters.length,
      verses: corpus.corpus.verses.length,
      aiAdapter: ai.activeAdapter,
      geminiConfigured: ai.geminiConfigured,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    return NextResponse.json(
      {
        ok: false,
        error: error instanceof Error ? error.message : "Health check failed",
      },
      { status: 503 },
    );
  }
}
