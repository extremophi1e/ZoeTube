"use client";

import { useState } from "react";
import clsx from "clsx";

import { getChildAvatarFallback } from "@/lib/child-avatar";

type ChildAvatarProps = {
  avatarUrl: string | null;
  className?: string;
  fallbackClassName?: string;
  name: string;
};

export function ChildAvatar({ avatarUrl, className, fallbackClassName, name }: ChildAvatarProps) {
  const [failedAvatarUrl, setFailedAvatarUrl] = useState<string | null>(null);
  const shouldShowImage = Boolean(avatarUrl) && avatarUrl !== failedAvatarUrl;

  return (
    <div
      className={clsx(
        "relative overflow-hidden rounded-full border border-white/80 bg-[radial-gradient(circle_at_30%_28%,rgba(255,255,255,0.98),rgba(255,255,255,0.82)_52%,rgba(255,115,184,0.16)_100%)] shadow-[0_12px_28px_rgba(74,41,95,0.14)]",
        className
      )}
    >
      <div
        aria-hidden="true"
        className={clsx(
          "absolute inset-0 flex items-center justify-center font-display text-3xl text-[var(--color-ink)]",
          fallbackClassName
        )}
      >
        {getChildAvatarFallback(name)}
      </div>

      {shouldShowImage ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          alt=""
          className="absolute inset-0 h-full w-full object-cover"
          onError={() => setFailedAvatarUrl(avatarUrl)}
          src={avatarUrl ?? undefined}
        />
      ) : null}
    </div>
  );
}
