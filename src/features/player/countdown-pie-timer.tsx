"use client";

type CountdownPieTimerProps = {
  expired?: boolean;
  progress: number;
};

export function CountdownPieTimer({ expired = false, progress }: CountdownPieTimerProps) {
  const normalizedProgress = Math.min(Math.max(progress, 0), 1);
  const redDegrees = (1 - normalizedProgress) * 360;

  return (
    <div
      aria-label="Viewing time remaining"
      className={`size-14 rounded-full border-[3px] border-[var(--color-sun)] shadow-[0_10px_28px_rgba(0,0,0,0.32)] ${
        expired ? "countdown-timer-expired" : ""
      }`}
      role="timer"
      style={{
        background: `conic-gradient(#ef4444 0deg ${redDegrees}deg, #ffffff ${redDegrees}deg 360deg)`
      }}
    />
  );
}
