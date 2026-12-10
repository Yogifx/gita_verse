import type { NextRequest } from "next/server";
import { jsonError, jsonOk } from "@/lib/api/http";
import { requireUser } from "@/server/auth/session";
import { createLaunchAnnouncementPack } from "@/server/content/announcement";

export async function POST(request: NextRequest) {
  try {
    const user = await requireUser();
    let projectId: string | undefined;
    try {
      const body = (await request.json()) as { projectId?: string };
      projectId = body.projectId;
    } catch {
      projectId = undefined;
    }

    const result = await createLaunchAnnouncementPack({
      ownerId: user.id,
      projectId,
    });
    return jsonOk(result, { status: 201 });
  } catch (error) {
    return jsonError(error);
  }
}
