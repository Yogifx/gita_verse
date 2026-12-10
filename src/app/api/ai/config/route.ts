import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import type { NextRequest } from "next/server";
import { jsonError, jsonOk } from "@/lib/api/http";
import { getAiProviderStatus, type GenerationAdapterName } from "@/lib/ai/generation-env";
import { testGeminiConnection } from "@/lib/ai/gemini-generation";
import { requireUser } from "@/server/auth/session";
import { ValidationError } from "@/server/persistence/errors";

const ENV_LOCAL_PATH = path.join(process.cwd(), ".env.local");

export async function POST(request: NextRequest) {
  try {
    await requireUser();
    let body: {
      adapter?: GenerationAdapterName;
      geminiApiKey?: string;
      geminiModel?: string;
      geminiImageModel?: string;
      testConnection?: boolean;
    };

    try {
      body = (await request.json()) as typeof body;
    } catch {
      throw new ValidationError("Request body must be JSON.");
    }

    const updates: Record<string, string> = {};

    if (body.adapter === "gemini" || body.adapter === "openai" || body.adapter === "deterministic") {
      process.env.GENERATION_ADAPTER = body.adapter;
      updates.GENERATION_ADAPTER = body.adapter;
    }

    if (typeof body.geminiApiKey === "string" && body.geminiApiKey.trim()) {
      const cleanKey = body.geminiApiKey.trim();
      process.env.GEMINI_API_KEY = cleanKey;
      updates.GEMINI_API_KEY = cleanKey;
    }

    if (typeof body.geminiModel === "string" && body.geminiModel.trim()) {
      const cleanModel = body.geminiModel.trim();
      process.env.GEMINI_MODEL = cleanModel;
      updates.GEMINI_MODEL = cleanModel;
    }

    if (typeof body.geminiImageModel === "string" && body.geminiImageModel.trim()) {
      const cleanImgModel = body.geminiImageModel.trim();
      process.env.GEMINI_IMAGE_MODEL = cleanImgModel;
      updates.GEMINI_IMAGE_MODEL = cleanImgModel;
    }

    let persistedToEnvFile = false;
    if (Object.keys(updates).length > 0) {
      try {
        await mergeEnvLocal(updates);
        persistedToEnvFile = true;
      } catch {
        // Cloud containers / serverless environments may have read-only app roots.
        // process.env is still updated for the live session.
        persistedToEnvFile = false;
      }
    }

    let testResult: { ok: boolean; model: string; reply: string } | undefined;
    if (body.testConnection) {
      testResult = await testGeminiConnection();
    }

    return jsonOk({
      status: getAiProviderStatus(),
      persistedToEnvFile,
      testResult,
    });
  } catch (error) {
    return jsonError(error);
  }
}

async function mergeEnvLocal(updates: Record<string, string>): Promise<void> {
  let existing = "";
  try {
    existing = await readFile(ENV_LOCAL_PATH, "utf8");
  } catch {
    existing = "";
  }

  const lines = existing ? existing.split(/\r?\n/) : [];
  const remaining = new Map(Object.entries(updates));
  const nextLines = lines.map((line) => {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#") || !trimmed.includes("=")) return line;
    const eqIndex = line.indexOf("=");
    const key = line.slice(0, eqIndex).trim();
    if (remaining.has(key)) {
      const val = remaining.get(key) ?? "";
      remaining.delete(key);
      return `${key}=${val}`;
    }
    return line;
  });

  for (const [key, val] of remaining.entries()) {
    nextLines.push(`${key}=${val}`);
  }

  const content = `${nextLines.filter((l, i, arr) => i < arr.length - 1 || l !== "").join("\n")}\n`;
  await writeFile(ENV_LOCAL_PATH, content, "utf8");
}
