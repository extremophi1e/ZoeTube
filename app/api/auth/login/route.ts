import { NextResponse } from "next/server";

import { loginPayloadSchema } from "@/lib/contracts/zoetube";
import {
  applyAuthCookie,
  clearPasscodeCookie,
  createAuthSession
} from "@/server/auth/session";
import { handleRouteError, parseJsonBody } from "@/server/http";
import { authenticateParent } from "@/server/services/setup-service";

export async function POST(request: Request) {
  try {
    const payload = await parseJsonBody(request, loginPayloadSchema);
    const user = await authenticateParent(payload);
    const authSession = await createAuthSession(user.id);

    const response = NextResponse.json({
      ok: true,
      data: {
        parentName: user.name
      }
    });

    applyAuthCookie(response, authSession.token, authSession.expiresAt);
    clearPasscodeCookie(response);

    return response;
  } catch (error) {
    return handleRouteError(error);
  }
}
