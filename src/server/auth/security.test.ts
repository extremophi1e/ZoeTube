import { describe, expect, it } from "vitest";

import { hashSecret, verifySecret } from "@/server/auth/security";

describe("security helpers", () => {
  it("hashes and verifies a password or passcode secret", async () => {
    const hash = await hashSecret("1234");

    expect(hash).not.toBe("1234");
    await expect(verifySecret(hash, "1234")).resolves.toBe(true);
    await expect(verifySecret(hash, "9999")).resolves.toBe(false);
  });
});
