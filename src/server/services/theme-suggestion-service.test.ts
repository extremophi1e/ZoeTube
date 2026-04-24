import { describe, expect, it, vi } from "vitest";

import {
  parseNameAssociationResponse,
  pickThemeFromNameAssociation,
  selectThemeForChildName
} from "@/server/services/theme-suggestion-service";

describe("theme suggestion service", () => {
  it("maps name associations to themes", () => {
    expect(pickThemeFromNameAssociation("girl")).toBe("pink");
    expect(pickThemeFromNameAssociation("boy")).toBe("blue");
    expect(pickThemeFromNameAssociation("unsure", () => "blue")).toBe("blue");
  });

  it("parses JSON association responses", () => {
    expect(parseNameAssociationResponse('{"association":"girl"}')).toBe("girl");
    expect(parseNameAssociationResponse('```json\n{"association":"boy"}\n```')).toBe("boy");
    expect(parseNameAssociationResponse("girl")).toBe("girl");
    expect(parseNameAssociationResponse("This name is more commonly associated with boys.")).toBe("boy");
    expect(parseNameAssociationResponse('{"association":"unknown"}')).toBe("unsure");
  });

  it("uses OpenAI output when available", async () => {
    const fetchImpl = vi.fn().mockResolvedValue({
      json: async () => ({ output_text: '{"association":"boy"}' }),
      ok: true
    });

    await expect(
      selectThemeForChildName("Test", {
        apiKey: "test-key",
        fetchImpl,
        model: "gpt-5-nano",
        randomTheme: () => "pink",
        timeoutMs: 100
      })
    ).resolves.toBe("blue");
    expect(fetchImpl).toHaveBeenCalledWith(
      "https://api.openai.com/v1/responses",
      expect.objectContaining({
        body: expect.stringContaining('"json_schema"'),
        method: "POST"
      })
    );
  });

  it("uses the random fallback when OpenAI is unavailable or unconfigured", async () => {
    await expect(
      selectThemeForChildName("Test", {
        apiKey: "",
        randomTheme: () => "pink"
      })
    ).resolves.toBe("pink");

    await expect(
      selectThemeForChildName("Test", {
        apiKey: "test-key",
        fetchImpl: vi.fn().mockRejectedValue(new Error("network failed")),
        randomTheme: () => "blue",
        timeoutMs: 100
      })
    ).resolves.toBe("blue");
  });
});
