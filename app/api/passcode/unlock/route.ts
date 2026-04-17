import { NextResponse } from "next/server";

import { passcodeUnlockPayloadSchema } from "@/lib/contracts/zoetube";
import {
  applyPasscodeCookie,
  createPasscodeUnlockSession,
  requireAuthContext
} from "@/server/auth/session";
import { handleRouteError, parseJsonBody } from "@/server/http";
import { verifyParentPasscode } from "@/server/services/setup-service";

export async function POST(request: Request) {
  try {
    const auth = await requireAuthContext();
    const payload = await parseJsonBody(request, passcodeUnlockPayloadSchema);

    await verifyParentPasscode(auth.parentUserId, payload.passcode);
    const passcodeSession = await createPasscodeUnlockSession(auth.parentUserId);

    const response = NextResponse.json({
      ok: true,
      data: {
        unlocked: true,
        expiresAt: passcodeSession.expiresAt.toISOString()
      }
    });

    applyPasscodeCookie(response, passcodeSession.token, passcodeSession.expiresAt);

    return response;
  } catch (error) {
    return handleRouteError(error);
  }
}
