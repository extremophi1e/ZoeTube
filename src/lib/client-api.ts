"use client";

type ApiEnvelope<T> = {
  ok: boolean;
  data: T;
  error?: string;
};

export async function apiRequest<T>(input: string, init?: RequestInit) {
  const headers = new Headers(init?.headers ?? {});
  const isFormData = typeof FormData !== "undefined" && init?.body instanceof FormData;

  if (!isFormData && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const response = await fetch(input, {
    ...init,
    headers
  });

  const payload = (await response.json()) as ApiEnvelope<T>;

  if (!response.ok || !payload.ok) {
    throw new Error(payload.error ?? "Request failed.");
  }

  return payload.data;
}
