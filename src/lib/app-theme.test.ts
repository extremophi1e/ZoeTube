import { afterEach, describe, expect, it } from "vitest";

import { applyAppTheme, getAppThemeColor } from "@/lib/app-theme";

describe("app theme helpers", () => {
  afterEach(() => {
    document.documentElement.removeAttribute("data-theme");
    document.querySelector('meta[name="theme-color"]')?.remove();
  });

  it("maps app themes to browser theme colors", () => {
    expect(getAppThemeColor("pink")).toBe("#ff73b8");
    expect(getAppThemeColor("blue")).toBe("#58b8ff");
  });

  it("updates the document theme and PWA theme-color meta tag", () => {
    applyAppTheme("blue");

    expect(document.documentElement.dataset.theme).toBe("blue");
    expect(document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')?.content).toBe("#58b8ff");
  });
});
