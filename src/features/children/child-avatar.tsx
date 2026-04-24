"use client";

import { useState } from "react";
import clsx from "clsx";
import { Pencil } from "lucide-react";

import { getChildAvatarFallback } from "@/lib/child-avatar";

type ChildAvatarProps = {
  avatarUrl: string | null;
  className?: string;
  editButtonClassName?: string;
  editMissingAvatarLabel?: string;
  fallbackClassName?: string;
  isEditMissingAvatarDisabled?: boolean;
  name: string;
  onEditMissingAvatar?: () => void;
};

export function ChildAvatar({
  avatarUrl,
  className,
  editButtonClassName,
  editMissingAvatarLabel,
  fallbackClassName,
  isEditMissingAvatarDisabled = false,
  name,
  onEditMissingAvatar
}: ChildAvatarProps) {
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

      {!avatarUrl && onEditMissingAvatar ? (
        <button
          aria-label={editMissingAvatarLabel ?? `Upload avatar for ${name}`}
          className={clsx(
            "absolute bottom-0 right-0 z-10 inline-flex size-7 items-center justify-center rounded-full border border-white/90 bg-white text-[var(--color-ink)] shadow-[0_8px_16px_rgba(74,41,95,0.18)] transition hover:scale-[1.03] hover:bg-[color:color-mix(in_oklab,var(--color-sun)_18%,white)] disabled:cursor-not-allowed disabled:opacity-50",
            editButtonClassName
          )}
          disabled={isEditMissingAvatarDisabled}
          onClick={(event) => {
            event.stopPropagation();
            onEditMissingAvatar();
          }}
          type="button"
        >
          <Pencil className="size-3.5" />
        </button>
      ) : null}
    </div>
  );
}
