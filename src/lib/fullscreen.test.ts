import { afterEach, describe, expect, it, vi } from "vitest";

import {
  getFullscreenElement,
  isDocumentFullscreen,
  isFullscreenSupported,
  isOrientationLockSupported,
  isStandaloneDisplayMode,
  lockLandscapeOrientation,
  unlockOrientation
} from "@/lib/fullscreen";

describe("fullscreen helpers", () => {
  afterEach(() => {
    Reflect.deleteProperty(document, "fullscreenElement");
    Reflect.deleteProperty(document.documentElement, "requestFullscreen");
    Reflect.deleteProperty(window, "matchMedia");
    Reflect.deleteProperty(window.navigator, "standalone");
    Reflect.deleteProperty(screen, "orientation");
  });

  it("detects standalone display mode from navigator.standalone", () => {
    Object.defineProperty(window.navigator, "standalone", {
      configurable: true,
      value: true
    });
    Object.defineProperty(window, "matchMedia", {
      configurable: true,
      value: vi.fn().mockReturnValue({
        addEventListener: vi.fn(),
        addListener: vi.fn(),
        dispatchEvent: vi.fn(),
        matches: false,
        media: "(display-mode: standalone)",
        onchange: null,
        removeEventListener: vi.fn(),
        removeListener: vi.fn()
      })
    });

    expect(isStandaloneDisplayMode()).toBe(true);
  });

  it("reports fullscreen support when requestFullscreen exists", () => {
    Object.defineProperty(document.documentElement, "requestFullscreen", {
      configurable: true,
      value: vi.fn()
    });

    expect(isFullscreenSupported()).toBe(true);
  });

  it("reads the current fullscreen element", () => {
    const element = document.createElement("div");
    Object.defineProperty(document, "fullscreenElement", {
      configurable: true,
      value: element
    });

    expect(getFullscreenElement()).toBe(element);
    expect(isDocumentFullscreen()).toBe(true);
  });

  it("reports orientation lock support and locks landscape", async () => {
    const lock = vi.fn().mockResolvedValue(undefined);
    const unlock = vi.fn();

    Object.defineProperty(screen, "orientation", {
      configurable: true,
      value: {
        lock,
        unlock
      }
    });

    expect(isOrientationLockSupported()).toBe(true);
    await lockLandscapeOrientation();
    expect(lock).toHaveBeenCalledWith("landscape");

    unlockOrientation();
    expect(unlock).toHaveBeenCalledTimes(1);
  });
});
