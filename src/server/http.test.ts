import { describe, expect, it } from "vitest";

import { handleRouteError, HttpError } from "@/server/http";

describe("handleRouteError", () => {
  it("does not expose unexpected error messages that may contain query text", async () => {
    const response = handleRouteError(new Error("select * from secrets where query = 'private search'"));
    const body = await response.json();

    expect(response.status).toBe(500);
    expect(body.error).toBe("Unexpected server error.");
    expect(body.error).not.toContain("private search");
  });

  it("keeps intentional HttpError messages", async () => {
    const response = handleRouteError(new HttpError("Playlist not found.", 404));
    const body = await response.json();

    expect(response.status).toBe(404);
    expect(body.error).toBe("Playlist not found.");
  });
});
