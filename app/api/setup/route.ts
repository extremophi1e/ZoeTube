import { NextResponse } from "next/server";

import { setupPayloadSchema } from "@/lib/contracts/zoetube";
import {
  applyAuthCookie,
  applyPasscodeCookie,
  createAuthSession,
  createPasscodeUnlockSession
} from "@/server/auth/session";
import { handleRouteError, ok, parseJsonBody } from "@/server/http";
import { createInitialSetup, isConfigured } from "@/server/services/setup-service";

export async function GET() {
  try {
    return ok({
      configured: await isConfigured()
    });
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function POST(request: Request) {
  try {
    const payload = await parseJsonBody(request, setupPayloadSchema);
    const created = await createInitialSetup(payload);
    const authSession = await createAuthSession(created.parentUserId);
    const passcodeSession = await createPasscodeUnlockSession(created.parentUserId);

    const response = NextResponse.json({
      ok: true,
      data: {
        configured: true
      }
    });

    applyAuthCookie(response, authSession.token, authSession.expiresAt);
    applyPasscodeCookie(response, passcodeSession.token, passcodeSession.expiresAt);

    return response;
  } catch (error) {
    return handleRouteError(error);
  }
}
