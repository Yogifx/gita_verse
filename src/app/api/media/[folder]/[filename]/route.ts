import { readFile } from "node:fs/promises";
import path from "node:path";
import { NextResponse, type NextRequest } from "next/server";
import {
  MEDIA_GENERATED_DIR,
  MEDIA_UPLOADS_DIR,
} from "@/server/persistence/paths";

type RouteParams = { params: Promise<{ folder: string; filename: string }> };

const CONTENT_TYPES: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".wav": "audio/wav",
  ".mp3": "audio/mpeg",
  ".ogg": "audio/ogg",
};

export async function GET(_request: NextRequest, { params }: RouteParams) {
  const { folder, filename } = await params;

  if (folder !== "uploads" && folder !== "generated") {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  // Prevent path traversal; allow only clean single-segment filenames
  const safeName = path.basename(filename);
  if (!safeName || safeName !== filename || safeName.includes("..")) {
    return NextResponse.json({ error: "Invalid filename" }, { status: 400 });
  }

  const primaryDir = folder === "uploads" ? MEDIA_UPLOADS_DIR : MEDIA_GENERATED_DIR;
  const legacyPublicDir = path.join(process.cwd(), "public", folder);

  const candidates = [path.join(primaryDir, safeName), path.join(legacyPublicDir, safeName)];

  for (const filePath of candidates) {
    try {
      const data = await readFile(filePath);
      const ext = path.extname(safeName).toLowerCase();
      return new NextResponse(data, {
        headers: {
          "Content-Type": CONTENT_TYPES[ext] ?? "application/octet-stream",
          "Cache-Control": "public, max-age=31536000, immutable",
        },
      });
    } catch {
      // Try next candidate path
    }
  }

  return NextResponse.json({ error: "Media file not found" }, { status: 404 });
}
