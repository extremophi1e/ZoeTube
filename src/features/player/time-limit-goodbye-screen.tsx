"use client";

import { useEffect } from "react";
import { X } from "lucide-react";

type TimeLimitGoodbyeScreenProps = {
  onExit: () => void;
};

export function TimeLimitGoodbyeScreen({ onExit }: TimeLimitGoodbyeScreenProps) {
  useEffect(() => {
    const audio = new Audio('/assets/goodbye-sound.mp3');
    
    audio.play().catch(error => {
      console.log("Autoplay was prevented. User interaction required:", error);
    });
  }, []);

  return (
    <div className="relative grid h-screen place-items-center overflow-hidden bg-[linear-gradient(135deg,#fff5fb_0%,#ffe7f4_45%,#e6fff8_100%)] px-6 text-center text-[var(--color-ink)]">
      <button
        aria-label="Exit child mode"
        className="absolute right-[max(env(safe-area-inset-right),1rem)] top-[max(env(safe-area-inset-top),1rem)] inline-flex size-8 items-center justify-center rounded-full border border-white/16 bg-black/35 text-white backdrop-blur-md transition hover:bg-black/50"
        onClick={onExit}
        type="button"
      >
        <X className="size-4" />
      </button>

      <div className="pointer-events-none absolute -left-20 top-12 size-56 rounded-full bg-[rgba(255,115,184,0.18)] blur-3xl" />
      <div className="pointer-events-none absolute -right-20 bottom-16 size-64 rounded-full bg-[rgba(151,234,214,0.25)] blur-3xl" />

      <section className="relative mx-auto max-w-xl rounded-[2.5rem] border border-white/70 bg-white/70 px-7 py-10 shadow-[0_24px_70px_rgba(74,41,95,0.16)] backdrop-blur-md">
        <div className="mx-auto grid size-36 place-items-center rounded-full bg-[rgba(255,115,184,0.16)] text-8xl shadow-inner">
          <span aria-hidden="true" className="wave-hand block">
            👋
          </span>
        </div>
        <p className="badge mx-auto mt-8 w-fit">All done</p>
        <h1 className="mt-4 font-display text-5xl leading-tight sm:text-6xl">Bye for now!</h1>
        <p className="mt-4 text-lg text-[color:color-mix(in_oklab,var(--color-ink)_72%,white)]">
          Watching time is over. Great job taking a break.
        </p>
      </section>
    </div>
  );
}
