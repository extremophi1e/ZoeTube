import { NextResponse } from "next/server";
import { ZodSchema } from "zod";

export class HttpError extends Error {
  constructor(
    message: string,
    public readonly status = 400
  ) {
    super(message);
    this.name = "HttpError";
  }
}

export async function parseJsonBody<T>(request: Request, schema: ZodSchema<T>) {
  const body = await request.json();
  const parsed = schema.safeParse(body);

  if (!parsed.success) {
    throw new HttpError(parsed.error.issues[0]?.message ?? "Invalid request body", 400);
  }

  return parsed.data;
}

export function ok<T>(data: T, init?: ResponseInit) {
  return NextResponse.json(
    {
      ok: true,
      data
    },
    init
  );
}

export function handleRouteError(error: unknown) {
  if (error instanceof HttpError) {
    return NextResponse.json(
      {
        ok: false,
        error: error.message
      },
      { status: error.status }
    );
  }

  const message =
    error instanceof Error ? error.message : "Unexpected server error. Check your environment configuration.";

  return NextResponse.json(
    {
      ok: false,
      error: message
    },
    { status: 500 }
  );
}
