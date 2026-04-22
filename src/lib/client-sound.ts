"use client";

import type { TimeLimitEndBehavior } from "@/lib/contracts/zoetube";
import { timeLimitBehaviorPlaysSound } from "@/lib/time-limit-end-behavior";

export const GOODBYE_SOUND_SRC = "/assets/goodbye-sound.mp3";

let goodbyeAudio: HTMLAudioElement | null = null;

function canUseAudio() {
  return typeof window !== "undefined" && typeof Audio !== "undefined";
}

function getGoodbyeAudio() {
  if (!canUseAudio()) {
    return null;
  }

  if (!goodbyeAudio) {
    goodbyeAudio = new Audio(GOODBYE_SOUND_SRC);
    goodbyeAudio.preload = "auto";
  }

  return goodbyeAudio;
}

export function shouldPlayTimeLimitSound(behavior: TimeLimitEndBehavior | null | undefined) {
  return timeLimitBehaviorPlaysSound(behavior);
}

export async function primeGoodbyeSound() {
  const audio = getGoodbyeAudio();
  if (!audio) {
    return;
  }

  try {
    const playResult = audio.play();
    await playResult;
    audio.pause();
    audio.currentTime = 0;
  } catch {
    // Browsers may still block priming; expiry playback remains best-effort.
  }
}

export function playGoodbyeSound() {
  const audio = getGoodbyeAudio();
  if (!audio) {
    return;
  }

  try {
    audio.currentTime = 0;
  } catch {
    // Some browsers reject currentTime before metadata is available.
  }

  const playResult = audio.play();
  playResult?.catch(() => undefined);
}

export function stopGoodbyeSound() {
  const audio = getGoodbyeAudio();
  if (!audio) {
    return;
  }

  audio.pause();

  try {
    audio.currentTime = 0;
  } catch {
    // Ignore cleanup failures from partially loaded media.
  }
}
