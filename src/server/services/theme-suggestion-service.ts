import { randomInt } from "node:crypto";

import type { ThemePreference } from "@/lib/contracts/zoetube";
import { env } from "@/server/config/env";

type NameAssociation = "boy" | "girl" | "unsure";

type ThemeSuggestionOptions = {
  apiKey?: string;
  fetchImpl?: typeof fetch;
  model?: string;
  randomTheme?: () => ThemePreference;
  timeoutMs?: number;
};

type OpenAiResponsePayload = {
  output?: Array<{
    content?: Array<{
      type?: string;
      text?: string;
    }>;
  }>;
  output_text?: string;
};

export function pickRandomTheme(): ThemePreference {
  return randomInt(2) === 0 ? "pink" : "blue";
}

export function pickThemeFromNameAssociation(
  association: NameAssociation,
  randomTheme: () => ThemePreference = pickRandomTheme
): ThemePreference {
  if (association === "girl") {
    return "pink";
  }

  if (association === "boy") {
    return "blue";
  }

  return randomTheme();
}

function extractOpenAiText(payload: OpenAiResponsePayload) {
  if (payload.output_text) {
    return payload.output_text;
  }

  return payload.output
    ?.flatMap((item) => item.content ?? [])
    .map((content) => content.text ?? "")
    .join("\n")
    .trim();
}

export function parseNameAssociationResponse(text: string): NameAssociation {
  const normalizedText = text
    .trim()
    .replace(/^```(?:json)?/i, "")
    .replace(/```$/i, "")
    .trim();

  try {
    const parsed = JSON.parse(normalizedText) as { association?: unknown };

    if (parsed.association === "girl" || parsed.association === "boy" || parsed.association === "unsure") {
      return parsed.association;
    }
  } catch {
    const lowerText = normalizedText.toLowerCase();

    if (lowerText.includes("girl")) {
      return "girl";
    }

    if (lowerText.includes("boy")) {
      return "boy";
    }
  }

  return "unsure";
}

async function inferNameAssociationWithOpenAi(childName: string, options: Required<Pick<ThemeSuggestionOptions, "apiKey" | "fetchImpl" | "model" | "timeoutMs">>) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), options.timeoutMs);

  try {
    const response = await options.fetchImpl("https://api.openai.com/v1/responses", {
      body: JSON.stringify({
        input:
          `You choose ZoeTube theme colors from common first-name associations. ` +
          `Do not infer identity. Only classify whether the first name is commonly associated with girls, boys, ` +
          `or is unsure/ambiguous. Child first name: ${childName}`,
        max_output_tokens: 40,
        model: options.model,
        text: {
          format: {
            additionalProperties: false,
            name: "name_association",
            schema: {
              properties: {
                association: {
                  enum: ["girl", "boy", "unsure"],
                  type: "string"
                }
              },
              required: ["association"],
              type: "object"
            },
            strict: true,
            type: "json_schema"
          }
        }
      }),
      headers: {
        Authorization: `Bearer ${options.apiKey}`,
        "Content-Type": "application/json"
      },
      method: "POST",
      signal: controller.signal
    });

    if (!response.ok) {
      return "unsure";
    }

    const payload = (await response.json()) as OpenAiResponsePayload;
    const text = extractOpenAiText(payload);

    if (!text) {
      return "unsure";
    }

    return parseNameAssociationResponse(text);
  } catch {
    return "unsure";
  } finally {
    clearTimeout(timeout);
  }
}

export async function selectThemeForChildName(
  childName: string,
  options: ThemeSuggestionOptions = {}
): Promise<ThemePreference> {
  const apiKey = options.apiKey ?? env.openAiApiKey;
  const randomTheme = options.randomTheme ?? pickRandomTheme;

  if (!apiKey) {
    return randomTheme();
  }

  const association = await inferNameAssociationWithOpenAi(childName.trim(), {
    apiKey,
    fetchImpl: options.fetchImpl ?? fetch,
    model: options.model ?? env.openAiModel,
    timeoutMs: options.timeoutMs ?? 5000
  });

  return pickThemeFromNameAssociation(association, randomTheme);
}
