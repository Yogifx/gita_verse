import os from "node:os";
import path from "node:path";

function resolveDataDir(): string {
  const explicit = process.env.GITAVERSE_DATA_DIR?.trim();
  if (explicit) return path.resolve(explicit);

  if (process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME) {
    return path.join(os.tmpdir(), "gitaverse-data");
  }

  return path.join(process.cwd(), "data");
}

export const DATA_DIR = resolveDataDir();
export const DB_FILE_PATH = path.join(DATA_DIR, "gitaverse-db.json");
export const MEDIA_UPLOADS_DIR = path.join(DATA_DIR, "media", "uploads");
export const MEDIA_GENERATED_DIR = path.join(DATA_DIR, "media", "generated");
