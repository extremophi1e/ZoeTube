import { Buffer } from "node:buffer";

import { CHILD_AVATAR_OUTPUT_MIME_TYPE, CHILD_AVATAR_UPLOAD_LIMIT_BYTES } from "@/lib/child-avatar";
import { requireAuthContext, requireParentMode } from "@/server/auth/session";
import { getChildAvatar, saveChildAvatar } from "@/server/services/child-service";
import { getSettings } from "@/server/services/settings-service";
import { handleRouteError, HttpError, ok } from "@/server/http";

type ChildAvatarRouteContext = {
  params: Promise<{
    childId: string;
  }>;
};

export async function GET(_request: Request, context: ChildAvatarRouteContext) {
  try {
    const auth = await requireAuthContext();
    const { childId } = await context.params;
    const avatar = await getChildAvatar(auth.householdId, childId);

    return new Response(avatar.data, {
      headers: {
        "Cache-Control": "private, max-age=31536000, immutable",
        "Content-Length": String(avatar.data.byteLength),
        "Content-Type": avatar.mimeType
      }
    });
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function POST(request: Request, context: ChildAvatarRouteContext) {
  try {
    const auth = await requireAuthContext();
    requireParentMode(auth);
    const { childId } = await context.params;
    const formData = await request.formData();
    const avatar = formData.get("avatar");

    if (!(avatar instanceof File)) {
      throw new HttpError("Choose an avatar image before saving.", 400);
    }

    if (avatar.type !== CHILD_AVATAR_OUTPUT_MIME_TYPE) {
      throw new HttpError("Avatar upload must be a WebP image.", 400);
    }

    if (avatar.size === 0 || avatar.size > CHILD_AVATAR_UPLOAD_LIMIT_BYTES) {
      throw new HttpError("Avatar image is too large.", 400);
    }

    await saveChildAvatar(auth.householdId, childId, Buffer.from(await avatar.arrayBuffer()), avatar.type);

    return ok(await getSettings(auth, childId));
  } catch (error) {
    return handleRouteError(error);
  }
}
