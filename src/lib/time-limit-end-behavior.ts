export function timeLimitBehaviorPlaysSound(behavior: string | null | undefined) {
  return behavior === "sound" || behavior === "sound_screen";
}

export function timeLimitBehaviorShowsScreen(behavior: string | null | undefined) {
  return behavior === "screen" || behavior === "sound_screen";
}
