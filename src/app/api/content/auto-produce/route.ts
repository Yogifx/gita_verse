import type { NextRequest } from "next/server";
import { jsonError, jsonOk } from "@/lib/api/http";
import { requireUser } from "@/server/auth/session";
import { autoProduceContent, type AutoProduceFormat } from "@/server/content/auto-produce";
import { ValidationError } from "@/server/persistence/errors";
import type { BriefAudience, BriefTone } from "@/types/brief";

export async function POST(request: NextRequest) {
  try {
    const user = await requireUser();
    let body: {
      projectId?: string;
      mode?: "uncovered" | "chapter" | "custom";
      chapter?: number;
      verses?: string[];
      count?: number;
      formats?: AutoProduceFormat[];
      audience?: BriefAudience;
      tone?: BriefTone;
      generateVisual?: boolean;
    };

    try {
      body = (await request.json()) as typeof body;
    } catch {
      throw new ValidationError("Request body must be JSON.");
    }

    const result = await autoProduceContent({
      ownerId: user.id,
      projectId: body.projectId,
      mode: body.mode ?? "uncovered",
      chapter: body.chapter,
      verses: body.verses,
      count: body.count,
      formats: body.formats ?? ["reel", "carousel", "post"],
      audience: body.audience,
      tone: body.tone,
      generateVisual: body.generateVisual ?? true,
    });

    return jsonOk(result, { status: 201 });
  } catch (error) {
    return jsonError(error);
  }
}
