import { NextResponse } from "next/server";

import {
  clearAuthCookie,
  clearPasscodeCookie,
  destroyAuthSession,
  destroyPasscodeSession,
  requireAuthContext,
  requireParentMode
} from "@/server/auth/session";
import { handleRouteError } from "@/server/http";

export async function POST() {
  try {
    const auth = await requireAuthContext();
    requireParentMode(auth);
    await destroyPasscodeSession();
    await destroyAuthSession();

    const response = NextResponse.json({
      ok: true,
      data: {
        loggedOut: true
      }
    });

    clearAuthCookie(response);
    clearPasscodeCookie(response);

    return response;
  } catch (error) {
    return handleRouteError(error);
  }
}
