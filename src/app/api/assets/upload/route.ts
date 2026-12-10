import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import type { NextRequest } from "next/server";
import { jsonError, jsonOk } from "@/lib/api/http";
import { requireUser } from "@/server/auth/session";
import { ValidationError } from "@/server/persistence/errors";
import { MEDIA_UPLOADS_DIR } from "@/server/persistence/paths";
import { createAsset } from "@/server/repositories/assets.repository";
import type { AssetCategory, AssetFileType } from "@/types/asset";

const VALID_CATEGORIES = new Set<AssetCategory>([
  "backgrounds",
  "images",
  "brand",
  "illustrations",
]);

function inferFileType(mime: string, fileName: string): AssetFileType {
  const lower = `${mime} ${fileName}`.toLowerCase();
  if (lower.includes("svg")) return "svg";
  if (lower.includes("png")) return "png";
  if (lower.includes("webp")) return "webp";
  if (lower.includes("jpeg") || lower.includes("jpg")) return "jpg";
  return "other";
}

export async function POST(request: NextRequest) {
  try {
    const user = await requireUser();
    const formData = await request.formData();

    const file = formData.get("file");
    if (!(file instanceof File) || file.size === 0) {
      throw new ValidationError("An image file is required for upload.");
    }

    const name = String(formData.get("name") ?? "").trim() || file.name.replace(/\.[^/.]+$/, "");
    const rawCategory = String(formData.get("category") ?? "backgrounds") as AssetCategory;
    const category: AssetCategory = VALID_CATEGORIES.has(rawCategory) ? rawCategory : "backgrounds";
    const rawTags = String(formData.get("tags") ?? "");
    const tags = rawTags
      .split(",")
      .map((tag) => tag.trim())
      .filter(Boolean);

    const width = Number(formData.get("width") ?? 0);
    const height = Number(formData.get("height") ?? 0);

    const type = inferFileType(file.type, file.name);
    const ext = type === "other" ? "bin" : type;
    const id = `asset-${Date.now()}-${randomUUID().slice(0, 8)}`;
    const fileName = `${id}.${ext}`;

    await mkdir(MEDIA_UPLOADS_DIR, { recursive: true });
    const bytes = Buffer.from(await file.arrayBuffer());
    await writeFile(path.join(MEDIA_UPLOADS_DIR, fileName), bytes);

    const now = new Date().toISOString();
    const created = await createAsset({
      id,
      ownerId: user.id,
      name,
      type,
      category,
      tags,
      dimensions: width > 0 && height > 0 ? { width, height } : undefined,
      size: bytes.byteLength,
      previewTone: "gold",
      previewUrl: `/api/media/uploads/${fileName}`,
      createdAt: now,
      updatedAt: now,
      status: "active",
    });

    return jsonOk(created, { status: 201 });
  } catch (error) {
    return jsonError(error);
  }
}
