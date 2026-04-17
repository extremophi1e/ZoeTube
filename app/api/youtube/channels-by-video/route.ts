import { youtubeChannelLookupPayloadSchema } from "@/lib/contracts/zoetube";
import { requireAuthContext } from "@/server/auth/session";
import { handleRouteError, ok, parseJsonBody } from "@/server/http";
import { lookupYoutubeChannelLinks } from "@/server/services/youtube-channel-service";

export async function POST(request: Request) {
  try {
    await requireAuthContext();
    const payload = await parseJsonBody(request, youtubeChannelLookupPayloadSchema);

    return ok({
      channelLinks: await lookupYoutubeChannelLinks(payload.videoIds)
    });
  } catch (error) {
    return handleRouteError(error);
  }
}
