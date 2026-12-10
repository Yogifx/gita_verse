import type { NextRequest } from "next/server";
import { jsonError, jsonOk } from "@/lib/api/http";
import { requireUser } from "@/server/auth/session";
import { generateAndStoreVisual } from "@/server/media/visual-generator";
import { ValidationError } from "@/server/persistence/errors";

export async function POST(request: NextRequest) {
  try {
    const user = await requireUser();
    let body: {
      name?: string;
      prompt?: string;
      aspectRatio?: "1:1" | "4:5" | "9:16";
      promptMode?: "improvise" | "exact";
      referenceImageDataUrl?: string;
      tags?: string[];
    };
    try {
      body = (await request.json()) as typeof body;
    } catch {
      throw new ValidationError("Request body must be JSON.");
    }

    const prompt = (body.prompt ?? "").trim();
    if (!prompt) {
      throw new ValidationError("A visual prompt or verse theme is required.");
    }

    const aspectRatio =
      body.aspectRatio === "1:1" || body.aspectRatio === "9:16" ? body.aspectRatio : "4:5";

    const result = await generateAndStoreVisual({
      ownerId: user.id,
      name: (body.name ?? "").trim() || `Backdrop · ${prompt.slice(0, 40)}`,
      prompt,
      aspectRatio,
      promptMode: body.promptMode === "exact" ? "exact" : "improvise",
      referenceImageDataUrl:
        typeof body.referenceImageDataUrl === "string" ? body.referenceImageDataUrl : undefined,
      tags: body.tags,
    });

    return jsonOk(result, { status: 201 });
  } catch (error) {
    return jsonError(error);
  }
}
