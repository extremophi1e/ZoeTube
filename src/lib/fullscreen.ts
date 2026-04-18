type FullscreenCapableElement = HTMLElement & {
  webkitRequestFullscreen?: () => Promise<void> | void;
};

type FullscreenCapableDocument = Document & {
  webkitExitFullscreen?: () => Promise<void> | void;
  webkitFullscreenElement?: Element | null;
};

type OrientationType = "landscape";

type StandaloneNavigator = Navigator & {
  standalone?: boolean;
};

type ScreenOrientationWithLock = ScreenOrientation & {
  lock?: (orientation: OrientationType) => Promise<void>;
  unlock?: () => void;
};

function getFullscreenDocument() {
  return document as FullscreenCapableDocument;
}

function getFullscreenRoot() {
  return document.documentElement as FullscreenCapableElement;
}

function getScreenOrientation() {
  if (typeof screen === "undefined") {
    return null;
  }

  return screen.orientation as ScreenOrientationWithLock | undefined | null;
}

export function isStandaloneDisplayMode() {
  if (typeof window === "undefined") {
    return false;
  }

  return window.matchMedia("(display-mode: standalone)").matches || (window.navigator as StandaloneNavigator).standalone === true;
}

export function isFullscreenSupported() {
  if (typeof document === "undefined") {
    return false;
  }

  const doc = getFullscreenDocument();
  const root = getFullscreenRoot();

  return Boolean(root.requestFullscreen || root.webkitRequestFullscreen || doc.exitFullscreen || doc.webkitExitFullscreen);
}

export function isOrientationLockSupported() {
  const orientation = getScreenOrientation();
  return Boolean(orientation?.lock && orientation?.unlock);
}

export function getFullscreenElement() {
  if (typeof document === "undefined") {
    return null;
  }

  const doc = getFullscreenDocument();
  return doc.fullscreenElement ?? doc.webkitFullscreenElement ?? null;
}

export function isDocumentFullscreen() {
  return getFullscreenElement() !== null;
}

export async function requestAppFullscreen() {
  const root = getFullscreenRoot();

  if (root.requestFullscreen) {
    await root.requestFullscreen();
    return;
  }

  if (root.webkitRequestFullscreen) {
    await root.webkitRequestFullscreen();
    return;
  }

  throw new Error("Fullscreen is not supported on this device.");
}

export async function exitAppFullscreen() {
  const doc = getFullscreenDocument();

  if (doc.exitFullscreen) {
    await doc.exitFullscreen();
    return;
  }

  if (doc.webkitExitFullscreen) {
    await doc.webkitExitFullscreen();
    return;
  }

  throw new Error("Fullscreen is not supported on this device.");
}

export async function lockLandscapeOrientation() {
  const orientation = getScreenOrientation();

  if (!orientation?.lock) {
    throw new Error("Orientation lock is not supported on this device.");
  }

  await orientation.lock("landscape");
}

export function unlockOrientation() {
  const orientation = getScreenOrientation();
  orientation?.unlock?.();
}
