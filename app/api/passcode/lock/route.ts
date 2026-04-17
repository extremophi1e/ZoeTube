import { NextResponse } from "next/server";

import {
  clearPasscodeCookie,
  destroyPasscodeSession,
  requireAuthContext
} from "@/server/auth/session";
import { handleRouteError } from "@/server/http";

export async function POST() {
  try {
    await requireAuthContext();
    await destroyPasscodeSession();

    const response = NextResponse.json({
      ok: true,
      data: {
        unlocked: false
      }
    });

    clearPasscodeCookie(response);

    return response;
  } catch (error) {
    return handleRouteError(error);
  }
}
