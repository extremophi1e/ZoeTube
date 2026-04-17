"use client";

type ApiEnvelope<T> = {
  ok: boolean;
  data: T;
  error?: string;
};

export async function apiRequest<T>(input: string, init?: RequestInit) {
  const response = await fetch(input, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {})
    }
  });

  const payload = (await response.json()) as ApiEnvelope<T>;

  if (!response.ok || !payload.ok) {
    throw new Error(payload.error ?? "Request failed.");
  }

  return payload.data;
}
