"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { startTransition } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowDown,
  ArrowUp,
  LoaderCircle,
  Lock,
  LogOut,
  Play,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
  WandSparkles
} from "lucide-react";

import { apiRequest } from "@/lib/client-api";
import type { AiSearchCandidate, BootstrapResponse, Playlist } from "@/lib/contracts/zoetube";
import { formatDuration } from "@/lib/utils";
import { PasscodeDialog } from "@/features/passcode/passcode-dialog";

type DashboardShellProps = {
  bootstrap: BootstrapResponse;
  onRefresh: () => void | Promise<void>;
};

type PendingProtectedAction = {
  action: () => Promise<void>;
  resolve: () => void;
  reject: (error: Error) => void;
};

export function DashboardShell({ bootstrap, onRefresh }: DashboardShellProps) {
  const router = useRouter();
  const [playlists, setPlaylists] = useState<Playlist[]>([]);
  const [selectedPlaylistId, setSelectedPlaylistId] = useState<string | null>(bootstrap.playback?.playlistId ?? null);
  const [renameDraft, setRenameDraft] = useState("");
  const [newPlaylistName, setNewPlaylistName] = useState("");
  const [manualVideoSource, setManualVideoSource] = useState("");
  const [aiQuery, setAiQuery] = useState("");
  const [aiResults, setAiResults] = useState<AiSearchCandidate[]>([]);
  const [selectedAiIds, setSelectedAiIds] = useState<string[]>([]);
  const [aiWarning, setAiWarning] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [passcodeOpen, setPasscodeOpen] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const pendingProtectedAction = useRef<PendingProtectedAction | null>(null);

  const loadPlaylists = useCallback(async () => {
    const data = await apiRequest<{ playlists: Playlist[] }>("/api/playlists");
    startTransition(() => {
      setPlaylists(data.playlists);
      setSelectedPlaylistId((current) => current ?? data.playlists[0]?.id ?? null);
    });
  }, []);

  useEffect(() => {
    void loadPlaylists();
  }, [loadPlaylists]);

  const selectedPlaylist = useMemo(
    () => playlists.find((playlist) => playlist.id === selectedPlaylistId) ?? playlists[0] ?? null,
    [playlists, selectedPlaylistId]
  );

  async function refreshAll() {
    await Promise.all([loadPlaylists(), onRefresh()]);
  }

  async function withProtectedAction(action: () => Promise<void>) {
    if (bootstrap.passcode.unlocked) {
      await action();
      return;
    }

    await new Promise<void>((resolve, reject) => {
      pendingProtectedAction.current = {
        action,
        resolve,
        reject
      };
      setPasscodeOpen(true);
    });
  }

  async function handlePasscodeSuccess() {
    setPasscodeOpen(false);
    const pending = pendingProtectedAction.current;
    pendingProtectedAction.current = null;

    try {
      await onRefresh();
      if (pending) {
        await pending.action();
        pending.resolve();
      }
    } catch (actionError) {
      const error = actionError instanceof Error ? actionError : new Error("Action failed.");
      pending?.reject(error);
    }
  }

  async function runAction(action: () => Promise<void>, actionKey: string | null = null) {
    setError(null);
    setIsBusy(true);
    setBusyAction(actionKey);

    try {
      await action();
    } catch (actionError) {
      setError(actionError instanceof Error ? actionError.message : "Action failed.");
    } finally {
      setIsBusy(false);
      setBusyAction(null);
    }
  }

  const playlistIds = playlists.map((playlist) => playlist.id);
  const selectedIndex = selectedPlaylist ? playlistIds.indexOf(selectedPlaylist.id) : -1;
  const renameValue = selectedPlaylist
    ? renameDraft && selectedPlaylist.id === selectedPlaylistId
      ? renameDraft
      : selectedPlaylist.name
    : "";

  return (
    <section className="mx-auto grid max-w-7xl gap-6 px-4 pb-10 pt-5 md:px-6 xl:grid-cols-[1.15fr_0.85fr]">
      <PasscodeDialog
        open={passcodeOpen}
        onClose={() => {
          pendingProtectedAction.current?.resolve();
          pendingProtectedAction.current = null;
          setPasscodeOpen(false);
        }}
        onUnlocked={handlePasscodeSuccess}
      />

      <div className="grid gap-6">
        <div className="panel overflow-hidden">
          <div className="absolute inset-y-0 right-0 w-1/2 rounded-full bg-[radial-gradient(circle_at_center,rgba(26,163,145,0.18),transparent_70%)]" />
          <div className="relative flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="badge">Parent dashboard</p>
              <h1 className="mt-4 font-display text-5xl leading-tight text-[var(--color-ink)]">
                {bootstrap.householdName ?? "ZoeTube"} keeps browsing inside the playlist you chose.
              </h1>
              <p className="mt-4 max-w-2xl text-base text-[color:color-mix(in_oklab,var(--color-ink)_72%,white)]">
                Logged in as {bootstrap.parentName}. Choose a playlist for child mode, manage approved videos, and use AI to
                find the next safe batch faster.
              </p>
            </div>

            <div className="flex flex-wrap gap-3">
              <button
                className={bootstrap.passcode.unlocked ? "button-primary" : "button-secondary"}
                onClick={() =>
                  runAction(async () => {
                    if (bootstrap.passcode.unlocked) {
                      await apiRequest("/api/passcode/lock", { method: "POST" });
                    } else {
                      await withProtectedAction(async () => undefined);
                    }
                    await onRefresh();
                  })
                }
                type="button"
              >
                {bootstrap.passcode.unlocked ? <ShieldCheck className="size-4" /> : <Lock className="size-4" />}
                {bootstrap.passcode.unlocked ? "Lock controls" : "Unlock controls"}
              </button>
              <button
                className="button-secondary"
                onClick={() =>
                  runAction(async () => {
                    await apiRequest("/api/auth/logout", { method: "POST" });
                    await onRefresh();
                  })
                }
                type="button"
              >
                <LogOut className="size-4" />
                Log out
              </button>
            </div>
          </div>

          <div className="relative mt-6 grid gap-3 md:grid-cols-3">
            <div className="rounded-[2rem] border border-white/60 bg-white/70 p-4">
              <p className="text-xs uppercase tracking-[0.25em] text-[var(--color-sun-deep)]">Controls</p>
              <p className="mt-2 text-2xl font-semibold text-[var(--color-ink)]">
                {bootstrap.passcode.unlocked ? "Unlocked" : "Passcode protected"}
              </p>
            </div>
            <div className="rounded-[2rem] border border-white/60 bg-white/70 p-4">
              <p className="text-xs uppercase tracking-[0.25em] text-[var(--color-teal-deep)]">Playlists</p>
              <p className="mt-2 text-2xl font-semibold text-[var(--color-ink)]">{playlists.length}</p>
            </div>
            <div className="rounded-[2rem] border border-white/60 bg-white/70 p-4">
              <p className="text-xs uppercase tracking-[0.25em] text-[var(--color-ink)]">Child mode</p>
              <p className="mt-2 text-2xl font-semibold text-[var(--color-ink)]">
                {bootstrap.playback ? bootstrap.playback.playlistName : "Idle"}
              </p>
            </div>
          </div>
        </div>

        <div className="panel">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="badge">Playlist selection</p>
              <h2 className="mt-3 font-display text-4xl text-[var(--color-ink)]">Choose what child mode can see.</h2>
            </div>

            {bootstrap.playback ? (
              <button className="button-primary" onClick={() => router.push("/player")} type="button">
                <Play className="size-4" />
                Continue active playback
              </button>
            ) : null}
          </div>

          <div className="mt-6 grid gap-4 md:grid-cols-2">
            {playlists.length === 0 ? (
              <div className="rounded-[2rem] border border-dashed border-[var(--color-sun)]/40 bg-white/60 p-6 text-sm text-[color:color-mix(in_oklab,var(--color-ink)_70%,white)]">
                Create the first playlist to start child mode.
              </div>
            ) : null}

            {playlists.map((playlist) => {
              const isSelected = selectedPlaylist?.id === playlist.id;
              const isActive = bootstrap.playback?.playlistId === playlist.id;

              return (
                <article
                  className={`rounded-[2rem] border p-5 text-left transition ${
                    isSelected
                      ? "border-[var(--color-teal)] bg-[color:color-mix(in_oklab,var(--color-teal)_12%,white)] shadow-lg"
                      : "border-white/70 bg-white/70 hover:-translate-y-0.5 hover:shadow-lg"
                  }`}
                  key={playlist.id}
                >
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <p className="text-xs uppercase tracking-[0.25em] text-[var(--color-sun-deep)]">{isActive ? "Active now" : "Playlist"}</p>
                      <h3 className="mt-2 text-2xl font-semibold text-[var(--color-ink)]">{playlist.name}</h3>
                      <p className="mt-2 text-sm text-[color:color-mix(in_oklab,var(--color-ink)_72%,white)]">
                        {playlist.videoCount} approved videos
                      </p>
                    </div>
                    <div className="grid gap-2">
                      <button
                        className="button-secondary"
                        onClick={() => {
                          setSelectedPlaylistId(playlist.id);
                          setRenameDraft(playlist.name);
                        }}
                        type="button"
                      >
                        Open
                      </button>
                      <button
                        className="button-secondary text-sm"
                        onClick={() => {
                          void runAction(async () => {
                            await apiRequest("/api/playback/select-playlist", {
                              method: "POST",
                              body: JSON.stringify({ playlistId: playlist.id })
                            });
                            await onRefresh();
                            router.push("/player");
                          });
                        }}
                        type="button"
                      >
                        <Play className="size-4" />
                        Play
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <input
              className="field min-w-[220px] flex-1"
              placeholder="New playlist name"
              value={newPlaylistName}
              onChange={(event) => setNewPlaylistName(event.target.value)}
            />
            <button
              className="button-primary"
              disabled={isBusy || newPlaylistName.trim().length === 0}
              onClick={() =>
                runAction(async () => {
                  await withProtectedAction(async () => {
                    await apiRequest("/api/playlists", {
                      method: "POST",
                      body: JSON.stringify({ name: newPlaylistName.trim() })
                    });
                    setNewPlaylistName("");
                    await refreshAll();
                  });
                })
              }
              type="button"
            >
              <Plus className="size-4" />
              Add playlist
            </button>
          </div>
        </div>
      </div>

      <aside className="grid gap-6">
        <div className="panel">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="badge">Playlist editor</p>
              <h2 className="mt-3 font-display text-4xl text-[var(--color-ink)]">
                {selectedPlaylist ? selectedPlaylist.name : "Select a playlist"}
              </h2>
            </div>
            {selectedPlaylist ? (
              <div className="flex gap-2">
                <button
                  className="button-secondary"
                  disabled={selectedIndex <= 0}
                  onClick={() =>
                    runAction(async () => {
                      await withProtectedAction(async () => {
                        const orderedIds = [...playlistIds];
                        [orderedIds[selectedIndex - 1], orderedIds[selectedIndex]] = [orderedIds[selectedIndex], orderedIds[selectedIndex - 1]];
                        await apiRequest("/api/playlists", {
                          method: "PATCH",
                          body: JSON.stringify({ orderedIds })
                        });
                        await refreshAll();
                      });
                    })
                  }
                  type="button"
                >
                  <ArrowUp className="size-4" />
                </button>
                <button
                  className="button-secondary"
                  disabled={selectedIndex === -1 || selectedIndex >= playlistIds.length - 1}
                  onClick={() =>
                    runAction(async () => {
                      await withProtectedAction(async () => {
                        const orderedIds = [...playlistIds];
                        [orderedIds[selectedIndex], orderedIds[selectedIndex + 1]] = [orderedIds[selectedIndex + 1], orderedIds[selectedIndex]];
                        await apiRequest("/api/playlists", {
                          method: "PATCH",
                          body: JSON.stringify({ orderedIds })
                        });
                        await refreshAll();
                      });
                    })
                  }
                  type="button"
                >
                  <ArrowDown className="size-4" />
                </button>
              </div>
            ) : null}
          </div>

          {selectedPlaylist ? (
            <>
              <div className="mt-5 flex flex-wrap items-center gap-3">
                <input
                  className="field min-w-[220px] flex-1"
                  value={renameValue}
                  onChange={(event) => setRenameDraft(event.target.value)}
                />
                <button
                  className="button-secondary"
                  disabled={isBusy || renameValue.trim().length === 0}
                  onClick={() =>
                    runAction(async () => {
                      await withProtectedAction(async () => {
                        await apiRequest(`/api/playlists/${selectedPlaylist.id}`, {
                          method: "PATCH",
                          body: JSON.stringify({ name: renameValue.trim() })
                        });
                        await refreshAll();
                      });
                    })
                  }
                  type="button"
                >
                  Rename
                </button>
                <button
                  className="button-secondary text-red-700"
                  onClick={() =>
                    runAction(async () => {
                      await withProtectedAction(async () => {
                        await apiRequest(`/api/playlists/${selectedPlaylist.id}`, {
                          method: "DELETE"
                        });
                        setSelectedPlaylistId(null);
                        await refreshAll();
                      });
                    })
                  }
                  type="button"
                >
                  <Trash2 className="size-4" />
                  Delete
                </button>
              </div>

              <div className="mt-6 grid gap-3">
                {selectedPlaylist.videos.length === 0 ? (
                  <div className="rounded-[2rem] border border-dashed border-[var(--color-teal)]/30 bg-white/60 p-5 text-sm text-[color:color-mix(in_oklab,var(--color-ink)_72%,white)]">
                    No approved videos yet. Paste a YouTube link below or use AI search to build the playlist.
                  </div>
                ) : null}

                {selectedPlaylist.videos.map((video, index) => (
                  <article className="rounded-[2rem] border border-white/70 bg-white/70 p-4" key={video.id}>
                    <div className="flex gap-4">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img alt="" className="h-20 w-32 rounded-2xl object-cover" src={video.thumbnailUrl} />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="min-w-0">
                            <h3 className="truncate text-lg font-semibold text-[var(--color-ink)]">{video.title}</h3>
                            <p className="truncate text-sm text-[color:color-mix(in_oklab,var(--color-ink)_70%,white)]">{video.channelTitle}</p>
                          </div>
                          <span className="badge">{formatDuration(video.durationSeconds)}</span>
                        </div>

                        <div className="mt-3 flex flex-wrap gap-2">
                          <button
                            className="button-secondary"
                            disabled={index === 0}
                            onClick={() =>
                              runAction(async () => {
                                await withProtectedAction(async () => {
                                  const orderedIds = [...selectedPlaylist.videos.map((item) => item.id)];
                                  [orderedIds[index - 1], orderedIds[index]] = [orderedIds[index], orderedIds[index - 1]];
                                  await apiRequest(`/api/playlists/${selectedPlaylist.id}/videos/order`, {
                                    method: "PATCH",
                                    body: JSON.stringify({ orderedIds })
                                  });
                                  await refreshAll();
                                });
                              })
                            }
                            type="button"
                          >
                            <ArrowUp className="size-4" />
                          </button>
                          <button
                            className="button-secondary"
                            disabled={index === selectedPlaylist.videos.length - 1}
                            onClick={() =>
                              runAction(async () => {
                                await withProtectedAction(async () => {
                                  const orderedIds = [...selectedPlaylist.videos.map((item) => item.id)];
                                  [orderedIds[index], orderedIds[index + 1]] = [orderedIds[index + 1], orderedIds[index]];
                                  await apiRequest(`/api/playlists/${selectedPlaylist.id}/videos/order`, {
                                    method: "PATCH",
                                    body: JSON.stringify({ orderedIds })
                                  });
                                  await refreshAll();
                                });
                              })
                            }
                            type="button"
                          >
                            <ArrowDown className="size-4" />
                          </button>
                          <button
                            className="button-secondary text-red-700"
                            onClick={() =>
                              runAction(async () => {
                                await withProtectedAction(async () => {
                                  await apiRequest(`/api/playlists/${selectedPlaylist.id}/videos/${video.id}`, {
                                    method: "DELETE"
                                  });
                                  await refreshAll();
                                });
                              })
                            }
                            type="button"
                          >
                            <Trash2 className="size-4" />
                            Remove
                          </button>
                        </div>
                      </div>
                    </div>
                  </article>
                ))}
              </div>

              <div className="mt-6 rounded-[2rem] border border-white/70 bg-white/70 p-5">
                <p className="text-xs uppercase tracking-[0.25em] text-[var(--color-sun-deep)]">Manual add</p>
                <h3 className="mt-2 text-2xl font-semibold text-[var(--color-ink)]">Paste one YouTube link and approve it.</h3>
                <p className="mt-2 text-sm text-[color:color-mix(in_oklab,var(--color-ink)_72%,white)]">
                  Drop in a normal YouTube URL, short link, shorts link, embed link, or raw 11-character video ID.
                </p>

                <div className="mt-4 flex flex-col gap-3 sm:flex-row">
                  <input
                    className="field flex-1"
                    placeholder="https://www.youtube.com/watch?v=..."
                    value={manualVideoSource}
                    onChange={(event) => setManualVideoSource(event.target.value)}
                  />
                  <button
                    className="button-primary"
                    disabled={isBusy || manualVideoSource.trim().length < 3}
                    onClick={() =>
                      runAction(async () => {
                        await withProtectedAction(async () => {
                          const response = await apiRequest<{
                            addedCount: number;
                            skippedCount: number;
                          }>(`/api/playlists/${selectedPlaylist.id}/videos/manual`, {
                            method: "POST",
                            body: JSON.stringify({ source: manualVideoSource.trim() })
                          });

                          if (response.skippedCount > 0) {
                            setError("That video is already approved in this playlist.");
                            return;
                          }

                          setManualVideoSource("");
                          await refreshAll();
                        });
                      })
                    }
                    type="button"
                  >
                    <Plus className="size-4" />
                    Add video
                  </button>
                </div>
              </div>
            </>
          ) : (
            <div className="mt-6 rounded-[2rem] border border-dashed border-[var(--color-sun)]/40 bg-white/60 p-6 text-sm text-[color:color-mix(in_oklab,var(--color-ink)_72%,white)]">
              Select a playlist on the left to rename it, reorder videos, run AI search, or launch child mode.
            </div>
          )}
        </div>

        <div className="panel">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="badge">AI search</p>
              <h2 className="mt-3 font-display text-4xl text-[var(--color-ink)]">Fetch the best 10 videos, then approve them.</h2>
            </div>
            <WandSparkles className="size-8 text-[var(--color-teal-deep)]" />
          </div>

          <div className="mt-5 flex flex-col gap-3 sm:flex-row">
            <input
              className="field flex-1"
              placeholder="Try: calm dinosaur science videos for preschool"
              value={aiQuery}
              onChange={(event) => setAiQuery(event.target.value)}
            />
            <button
              className="button-primary"
              disabled={!selectedPlaylist || aiQuery.trim().length < 2 || isBusy}
              onClick={() =>
                runAction(async () => {
              await withProtectedAction(async () => {
                    const response = await apiRequest<{
                      runId: string;
                      candidates: AiSearchCandidate[];
                      warning?: string | null;
                    }>("/api/ai/video-search", {
                      method: "POST",
                      body: JSON.stringify({ query: aiQuery.trim() })
                    });
                    setAiResults(response.candidates);
                    setSelectedAiIds(response.candidates.map((candidate) => candidate.youtubeVideoId));
                    setAiWarning(response.warning ?? null);
                  });
                }, "ai-search")
              }
              type="button"
            >
              {busyAction === "ai-search" ? <LoaderCircle className="size-4 animate-spin" /> : <Search className="size-4" />}
              {busyAction === "ai-search" ? "Searching..." : "Search with AI"}
            </button>
          </div>

          <div className="mt-5 grid gap-3">
            {aiResults.map((candidate) => {
              const checked = selectedAiIds.includes(candidate.youtubeVideoId);
              return (
                <label
                  className={`grid gap-3 rounded-[2rem] border p-4 ${
                    checked ? "border-[var(--color-teal)] bg-[color:color-mix(in_oklab,var(--color-teal)_12%,white)]" : "border-white/70 bg-white/70"
                  }`}
                  key={candidate.youtubeVideoId}
                >
                  <div className="flex gap-3">
                    <input
                      checked={checked}
                      className="mt-2 size-4 accent-[var(--color-teal-deep)]"
                      onChange={(event) =>
                        setSelectedAiIds((current) =>
                          event.target.checked
                            ? [...current, candidate.youtubeVideoId]
                            : current.filter((id) => id !== candidate.youtubeVideoId)
                        )
                      }
                      type="checkbox"
                    />
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img alt="" className="h-20 w-32 rounded-2xl object-cover" src={candidate.thumbnailUrl} />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0">
                          <h3 className="truncate text-lg font-semibold text-[var(--color-ink)]">{candidate.title}</h3>
                          <p className="truncate text-sm text-[color:color-mix(in_oklab,var(--color-ink)_70%,white)]">
                            {candidate.channelTitle}
                          </p>
                        </div>
                        <div className="flex gap-2">
                          <span className="badge">{formatDuration(candidate.durationSeconds)}</span>
                          <span className="badge">{Math.round(candidate.score * 100)}%</span>
                        </div>
                      </div>
                      <p className="mt-2 text-sm text-[color:color-mix(in_oklab,var(--color-ink)_78%,white)]">{candidate.reason}</p>
                    </div>
                  </div>
                </label>
              );
            })}
          </div>

          {aiResults.length > 0 ? (
            <div className="mt-5 flex flex-wrap gap-3">
              <button
                className="button-primary"
                disabled={!selectedPlaylist || selectedAiIds.length === 0 || isBusy}
                onClick={() =>
                  runAction(async () => {
                    if (!selectedPlaylist) {
                      return;
                    }

                    await withProtectedAction(async () => {
                      const videos = aiResults
                        .filter((candidate) => selectedAiIds.includes(candidate.youtubeVideoId))
                        .map((candidate) => ({
                          youtubeVideoId: candidate.youtubeVideoId,
                          title: candidate.title,
                          channelTitle: candidate.channelTitle,
                          description: candidate.description,
                          thumbnailUrl: candidate.thumbnailUrl,
                          durationSeconds: candidate.durationSeconds
                        }));

                      await apiRequest(`/api/playlists/${selectedPlaylist.id}/videos/bulk`, {
                        method: "POST",
                        body: JSON.stringify({ videos })
                      });

                      setAiResults([]);
                      setSelectedAiIds([]);
                      setAiWarning(null);
                      await refreshAll();
                    });
                  })
                }
                type="button"
              >
                <Plus className="size-4" />
                Add approved videos
              </button>
              <button
                className="button-secondary"
                onClick={() => {
                  setAiResults([]);
                  setSelectedAiIds([]);
                  setAiWarning(null);
                }}
                type="button"
              >
                Clear results
              </button>
            </div>
          ) : null}

          {aiWarning ? (
            <div className="mt-5 rounded-3xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-800">
              {aiWarning}
            </div>
          ) : null}

          {error ? <div className="mt-5 rounded-3xl border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div> : null}
        </div>
      </aside>
    </section>
  );
}
