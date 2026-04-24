import clsx from "clsx";

function SkeletonBlock({ className }: { className?: string }) {
  return <div aria-hidden="true" className={clsx("skeleton-block", className)} />;
}

export function PlaylistCardsSkeleton({ count = 4 }: { count?: number }) {
  return (
    <>
      {Array.from({ length: count }, (_, index) => (
        <article className="rounded-[2rem] border border-[color:color-mix(in_oklab,var(--color-sun)_18%,white)] bg-white/78 p-5 shadow-[0_14px_32px_rgba(74,41,95,0.08)]" key={index}>
          <div className="flex flex-col gap-4">
            <div className="overflow-hidden rounded-[1.5rem] border border-white/70 bg-[color:color-mix(in_oklab,var(--color-ink)_6%,white)]">
              <div className="relative aspect-video">
                <SkeletonBlock className="absolute inset-0 rounded-none" />
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                  <SkeletonBlock className="size-16 rounded-full border border-white/45 bg-white/30" />
                </div>
              </div>
            </div>

            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 flex-1 space-y-3 pt-1">
                <SkeletonBlock className="h-7 w-3/4 rounded-2xl" />
                <SkeletonBlock className="h-4 w-24 rounded-full" />
              </div>
              <SkeletonBlock className="size-10 shrink-0 rounded-full" />
            </div>
          </div>
        </article>
      ))}
    </>
  );
}

export function DashboardLoadingSkeleton({ showChildSelector }: { showChildSelector: boolean }) {
  return (
    <section className="grid min-w-0 gap-6 px-3 pb-10 pt-5 sm:px-4 md:px-6">
      <div className="flex items-center gap-4 pr-20 pt-1 sm:pr-24">
        <SkeletonBlock className="size-14 shrink-0 rounded-full sm:size-16" />
        <div className="min-w-0 flex-1 space-y-3">
          <SkeletonBlock className="h-10 max-w-[20rem] rounded-[1.75rem] sm:h-12" />
        </div>
      </div>

      {showChildSelector ? (
        <div className="panel p-3 sm:p-4" data-loading-shell-child-selector="conditional">
          <div className="flex flex-wrap gap-2 pb-1">
            {Array.from({ length: 4 }, (_, index) => (
              <div className="rounded-[1.7rem] bg-white/45 px-2 py-3 text-center" key={index}>
                <div className="flex min-w-[5.75rem] flex-col items-center gap-2">
                  <SkeletonBlock className="size-[4.5rem] rounded-full sm:size-20" />
                  <SkeletonBlock className="h-4 w-14 rounded-full" />
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      <div className="panel">
        <div className="flex items-center justify-end gap-2">
          <SkeletonBlock className="h-10 w-28 rounded-full" />
          <SkeletonBlock className="size-12 rounded-full" />
        </div>

        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <PlaylistCardsSkeleton />
        </div>
      </div>
    </section>
  );
}

export function AuthLoadingSkeleton() {
  return (
    <section className="mx-auto max-w-xl">
      <div className="panel">
        <div className="space-y-4">
          <SkeletonBlock className="h-8 w-28 rounded-full" />
          <SkeletonBlock className="h-12 w-2/3 rounded-[1.75rem]" />
        </div>

        <div className="mt-8 grid gap-4">
          <div className="space-y-2">
            <SkeletonBlock className="h-4 w-14 rounded-full" />
            <SkeletonBlock className="h-14 rounded-[1.2rem]" />
          </div>
          <div className="space-y-2">
            <SkeletonBlock className="h-4 w-20 rounded-full" />
            <SkeletonBlock className="h-14 rounded-[1.2rem]" />
          </div>
          <div className="mt-2 flex gap-3">
            <SkeletonBlock className="h-12 w-28 rounded-full" />
            <SkeletonBlock className="h-12 w-40 rounded-full" />
          </div>
        </div>
      </div>
    </section>
  );
}
