import { jsonError, jsonOk } from "@/lib/api/http";
import { getAiProviderStatus } from "@/lib/ai/generation-env";
import { requireUser } from "@/server/auth/session";

export async function GET() {
  try {
    await requireUser();
    return jsonOk(getAiProviderStatus());
  } catch (error) {
    return jsonError(error);
  }
}
