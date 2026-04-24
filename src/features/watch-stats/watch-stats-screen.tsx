"use client";

import { useCallback, useEffect, useState } from "react";
import { startTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, LoaderCircle } from "lucide-react";

import { apiRequest } from "@/lib/client-api";
import type { WatchStatsResponse } from "@/lib/contracts/zoetube";
import { ChildAvatar } from "@/features/children/child-avatar";
import { YoutubePreviewLightbox } from "@/features/dashboard/youtube-preview-lightbox";

function formatWatchDuration(totalSeconds: number) {
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  if (hours > 0) {
    return `${hours}h ${minutes}m`;
  }

  if (minutes > 0) {
    return `${minutes}m ${seconds}s`;
  }

  return `${seconds}s`;
}

function formatDateLabel(dateKey: string) {
  const date = new Date(`${dateKey}T00:00:00`);
  return new Intl.DateTimeFormat(undefined, {
    day: "numeric",
    month: "long",
    weekday: "long",
    year: "numeric"
  }).format(date);
}

export function WatchStatsScreen() {
  const router = useRouter();
  const [stats, setStats] = useState<WatchStatsResponse | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [previewVideoId, setPreviewVideoId] = useState<string | null>(null);

  const loadStats = useCallback(async (page: number) => {
    setIsLoading(true);
    try {
      const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
      const data = await apiRequest<WatchStatsResponse>(
        `/api/watch-stats?timezone=${encodeURIComponent(timeZone)}&page=${page}`
      );

      startTransition(() => {
        setStats(data);
        setCurrentPage(data.page);
        setError(null);
      });
    } catch (loadError) {
      startTransition(() => {
        setError(loadError instanceof Error ? loadError.message : "Unable to load watch stats.");
      });
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadStats(currentPage);
  }, [currentPage, loadStats]);

  function goToPage(page: number) {
    setCurrentPage(page);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  const showPagination = !isLoading && (stats?.totalDays ?? 0) > 10;

  return (
    <main className="relative isolate min-h-[var(--zoetube-viewport-height)] overflow-x-clip px-4 pb-10 pt-[max(env(safe-area-inset-top),1rem)] md:px-6">
      <div aria-hidden="true" className="ambient-glow ambient-grid pointer-events-none absolute inset-0 -z-10 overflow-hidden" />

      {previewVideoId ? (
        <YoutubePreviewLightbox
          onClose={() => setPreviewVideoId(null)}
          title="Watched video preview"
          videoId={previewVideoId}
        />
      ) : null}

      <div className="mx-auto grid w-full max-w-5xl gap-6">
        <div className="flex items-center justify-between gap-3">
          <button className="button-secondary" onClick={() => router.push("/")} type="button">
            <ArrowLeft className="size-4" />
            Dashboard
          </button>
        </div>

        {stats ? (
          <div className="mt-4 flex items-center gap-4">
            <ChildAvatar
              avatarUrl={stats.avatarUrl}
              className="size-14 shrink-0 sm:size-16"
              fallbackClassName="text-3xl sm:text-4xl"
              name={stats.childName}
            />
            <h1 className="font-display text-5xl leading-tight text-[var(--color-ink)]">
              {stats.childName}&apos;s Watch Stats
            </h1>
          </div>
        ) : null}

        {error ? (
          <section className="panel border-red-200 bg-red-50 text-red-800">
            <p>{error}</p>
            <button className="button-secondary mt-4" onClick={() => void loadStats(currentPage)} type="button">
              Try again
            </button>
          </section>
        ) : null}

        {isLoading ? (
          <section className="panel grid min-h-48 place-items-center text-center">
            <div>
              <LoaderCircle className="mx-auto size-8 animate-spin text-[var(--color-sun)]" />
              <p className="mt-3 text-sm text-[var(--color-ink-soft)]">Loading watch stats...</p>
            </div>
          </section>
        ) : null}

        {!isLoading && stats?.totalDays === 0 ? (
          <section className="panel text-center">
            <p className="badge mx-auto w-fit">No stats yet</p>
            <h2 className="mt-4 font-display text-4xl text-[var(--color-ink)]">Start a playlist to collect stats.</h2>
            <p className="mt-3 text-sm text-[var(--color-ink-soft)]">
              ZoeTube will begin tracking the next time child mode starts playing a video.
            </p>
          </section>
        ) : null}

        <div className="grid gap-5">
          {stats?.days.map((day) => (
            <article className="panel" key={day.date}>
              <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <p className="badge">{day.date}</p>
                  <h2 className="mt-3 font-display text-4xl text-[var(--color-ink)]">{formatDateLabel(day.date)}</h2>
                </div>

                <div className="grid grid-cols-2 gap-3 sm:min-w-72">
                  <div className="rounded-[1.5rem] border border-[rgba(217,76,151,0.14)] bg-white/72 p-4">
                    <p className="text-xs uppercase tracking-[0.22em] text-[var(--color-ink-soft)]">
                      Total watch time
                    </p>
                    <p className="mt-2 text-2xl font-semibold text-[var(--color-ink)]">
                      {formatWatchDuration(day.totalWatchSeconds)}
                    </p>
                  </div>
                  <div className="rounded-[1.5rem] border border-[rgba(217,76,151,0.14)] bg-white/72 p-4">
                    <p className="text-xs uppercase tracking-[0.22em] text-[var(--color-ink-soft)]">Sessions</p>
                    <p className="mt-2 text-2xl font-semibold text-[var(--color-ink)]">{day.totalWatchSessions}</p>
                  </div>
                </div>
              </div>

              <div className="mt-6 grid gap-5">
                <section>
                  <h3 className="text-sm font-semibold uppercase tracking-[0.22em] text-[var(--color-ink-soft)]">
                    Videos watched
                  </h3>
                  {day.videos.length > 0 ? (
                    <div className="mt-3 grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-6">
                      {day.videos.map((video) => (
                        <button
                          aria-label={`Preview watched video ${video.youtubeVideoId}`}
                          className="overflow-hidden rounded-2xl border border-white/70 bg-white text-left shadow-[0_10px_22px_rgba(74,41,95,0.08)] transition hover:-translate-y-0.5 hover:shadow-lg cursor-pointer"
                          key={video.youtubeVideoId}
                          onClick={() => setPreviewVideoId(video.youtubeVideoId)}
                          type="button"
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img alt="Watched video thumbnail" className="aspect-video w-full object-cover" src={video.thumbnailUrl} />
                          <p className="px-3 py-2 text-center text-xs font-semibold text-[var(--color-ink)]">
                            {formatWatchDuration(video.totalWatchSeconds)}
                          </p>
                        </button>
                      ))}
                    </div>
                  ) : (
                    <p className="mt-3 text-sm text-[var(--color-ink-soft)]">No playing time was recorded.</p>
                  )}
                </section>
                
              </div>
            </article>
          ))}
        </div>

        {showPagination && stats ? (
          <nav aria-label="Watch stats pages" className="panel flex flex-wrap items-center justify-center gap-2">
            {Array.from({ length: stats.totalPages }, (_, index) => index + 1).map((page) => (
              <button
                aria-current={page === stats.page ? "page" : undefined}
                className={`inline-flex size-10 items-center justify-center rounded-full border text-sm font-semibold transition ${
                  page === stats.page
                    ? "border-[var(--color-sun)] bg-[var(--color-sun)] text-white shadow-[0_10px_24px_rgba(217,76,151,0.24)]"
                    : "border-white/70 bg-white/70 text-[var(--color-ink)] hover:-translate-y-0.5 hover:bg-white"
                }`}
                disabled={page === stats.page || isLoading}
                key={page}
                onClick={() => goToPage(page)}
                type="button"
              >
                {page}
              </button>
            ))}
          </nav>
        ) : null}
      </div>
    </main>
  );
}
