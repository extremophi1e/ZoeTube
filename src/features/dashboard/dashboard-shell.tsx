"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from "react";
import { startTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowUp, LoaderCircle, LogOut, Menu, Pencil, Play, Plus, Search, Trash2 } from "lucide-react";
import { createPortal } from "react-dom";

import {
  CHILD_AVATAR_OUTPUT_MIME_TYPE,
  CHILD_AVATAR_SOURCE_LIMIT_BYTES,
  CHILD_AVATAR_SOURCE_MIME_TYPES,
  isSupportedChildAvatarSourceType
} from "@/lib/child-avatar";
import { apiRequest } from "@/lib/client-api";
import type { AiSearchCandidate, AppMode, BootstrapResponse, Child, Playlist, PlaylistVideo, SettingsResponse } from "@/lib/contracts/zoetube";
import { primeGoodbyeSound, shouldPlayTimeLimitSound } from "@/lib/client-sound";
import { MAX_CUSTOM_TIME_LIMIT_MINUTES, TIME_LIMIT_PRESET_MINUTES } from "@/lib/time-limit";
import {
  buildOptimisticPlaybackSession,
  writePendingChildFullscreenRequest,
  pickPlaybackStartIndex,
  readDashboardError,
  writeDashboardError,
  writeFailedOptimisticPlayback,
  writePendingOptimisticPlayback
} from "@/lib/optimistic-playback";
import { isStandaloneDisplayMode, lockLandscapeOrientation, requestAppFullscreen, unlockOrientation } from "@/lib/fullscreen";
import { applyAppTheme } from "@/lib/app-theme";
import { writeLoadingShellHint } from "@/lib/loading-shell-hint";
import { formatDuration } from "@/lib/utils";
import { ChildAvatar } from "@/features/children/child-avatar";
import { PasscodeDialog } from "@/features/passcode/passcode-dialog";
import { ChildAvatarCropDialog } from "@/features/settings/child-avatar-crop-dialog";
import { PlaylistCardsSkeleton } from "@/features/dashboard/dashboard-skeleton";
import { YoutubePreviewLightbox } from "@/features/dashboard/youtube-preview-lightbox";

type DashboardShellProps = {
  bootstrap: BootstrapResponse;
  onBootstrapUpdate: (nextBootstrap: BootstrapResponse | null) => void;
  onRefresh: () => void | Promise<void>;
};

type PreviewVideo = {
  youtubeVideoId: string;
  title: string;
};

type PendingStartSelection = {
  label: string;
  requestedTimeLimitMinutes: number | null;
};

const INVALID_YOUTUBE_SOURCE_ERROR = "Paste a valid YouTube video URL or 11-character video ID.";
const YOUTUBE_VIDEO_ID_PATTERN = /^[A-Za-z0-9_-]{11}$/;

function reindexVideos(videos: PlaylistVideo[]) {
  return videos.map((video, index) => ({
    ...video,
    sortOrder: index
  }));
}

function reindexPlaylists(playlists: Playlist[]) {
  return playlists.map((playlist, index) => ({
    ...playlist,
    sortOrder: index
  }));
}

function extractYoutubeVideoId(source: string) {
  const trimmed = source.trim();
  if (YOUTUBE_VIDEO_ID_PATTERN.test(trimmed)) {
    return trimmed;
  }

  const normalizedSource = /^[a-z]+:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;

  let url: URL;
  try {
    url = new URL(normalizedSource);
  } catch {
    throw new Error(INVALID_YOUTUBE_SOURCE_ERROR);
  }

  const hostname = url.hostname.replace(/^www\./, "").toLowerCase();
  if (hostname === "youtu.be") {
    const candidate = url.pathname.split("/").filter(Boolean)[0];
    if (!candidate || !YOUTUBE_VIDEO_ID_PATTERN.test(candidate)) {
      throw new Error(INVALID_YOUTUBE_SOURCE_ERROR);
    }
    return candidate;
  }

  if (hostname.endsWith("youtube.com")) {
    if (url.pathname === "/watch") {
      const candidate = url.searchParams.get("v");
      if (!candidate || !YOUTUBE_VIDEO_ID_PATTERN.test(candidate)) {
        throw new Error(INVALID_YOUTUBE_SOURCE_ERROR);
      }
      return candidate;
    }

    const [, section, id] = url.pathname.split("/");
    if ((section === "embed" || section === "live" || section === "shorts") && id && YOUTUBE_VIDEO_ID_PATTERN.test(id)) {
      return id;
    }
  }

  throw new Error(INVALID_YOUTUBE_SOURCE_ERROR);
}

function buildOptimisticPlaylistVideo(
  video: Omit<PlaylistVideo, "id" | "sortOrder">,
  sortOrder: number
): PlaylistVideo {
  return {
    ...video,
    id: crypto.randomUUID(),
    sortOrder
  };
}

function getBrowserTimeZone() {
  return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
}

function formatWatchTimeLeft(seconds: number) {
  const isNegative = seconds < 0;
  const absoluteSeconds = Math.abs(seconds);
  const minutes = Math.floor(absoluteSeconds / 60);
  const remainingSeconds = absoluteSeconds % 60;
  const value = minutes > 0 ? `${minutes}m${remainingSeconds > 0 ? ` ${remainingSeconds}s` : ""}` : `${remainingSeconds}s`;

  return isNegative ? `Over by ${value}` : value;
}

function resolveDashboardEffectiveTimeLimitSeconds(
  requestedTimeLimitMinutes: number | null,
  dailyLimitOverride: boolean,
  settings: SettingsResponse | null
) {
  if (!settings?.dailyWatch.enabled || dailyLimitOverride) {
    return requestedTimeLimitMinutes === null ? null : requestedTimeLimitMinutes * 60;
  }

  const remainingSeconds = Math.max(0, settings.dailyWatch.remainingSeconds);

  if (requestedTimeLimitMinutes === null) {
    return remainingSeconds;
  }

  return Math.min(requestedTimeLimitMinutes * 60, remainingSeconds);
}

export function DashboardShell({ bootstrap, onBootstrapUpdate, onRefresh }: DashboardShellProps) {
  const router = useRouter();
  const avatarInputRef = useRef<HTMLInputElement | null>(null);
  const optimisticAvatarUrlRef = useRef<string | null>(null);
  const [appMode, setAppMode] = useState<AppMode>(bootstrap.appMode);
  const [childModeChildId, setChildModeChildId] = useState<string | null>(bootstrap.childModeChildId);
  const [children, setChildren] = useState<Child[]>(bootstrap.children);
  const [selectedChildId, setSelectedChildId] = useState<string | null>(bootstrap.selectedChildId);
  const activeChildId = childModeChildId ?? selectedChildId ?? children[0]?.id ?? null;
  const selectedChild = useMemo(
    () => children.find((child) => child.id === activeChildId) ?? children[0] ?? null,
    [activeChildId, children]
  );
  const isChildMode = appMode === "child" && Boolean(childModeChildId);
  const dashboardTitle = selectedChild ? `${selectedChild.name}'s Playlists` : "Playlists";
  const [playlists, setPlaylists] = useState<Playlist[]>([]);
  const [playlistsLoading, setPlaylistsLoading] = useState(
    Boolean(bootstrap.childModeChildId ?? bootstrap.selectedChildId ?? bootstrap.children[0]?.id)
  );
  const [channelLinks, setChannelLinks] = useState<Record<string, string>>({});
  const [lightboxVideo, setLightboxVideo] = useState<PreviewVideo | null>(null);
  const [childModePickerOpen, setChildModePickerOpen] = useState(false);
  const [childModePasscodeOpen, setChildModePasscodeOpen] = useState(false);
  const [createPlaylistOpen, setCreatePlaylistOpen] = useState(false);
  const [deletePlaylistOpen, setDeletePlaylistOpen] = useState(false);
  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false);
  const [playlistStartTarget, setPlaylistStartTarget] = useState<Playlist | null>(null);
  const [playlistStartSettings, setPlaylistStartSettings] = useState<SettingsResponse | null>(null);
  const [playlistStartSettingsLoading, setPlaylistStartSettingsLoading] = useState(false);
  const [pendingStartSelection, setPendingStartSelection] = useState<PendingStartSelection | null>(null);
  const [customTimeLimitOpen, setCustomTimeLimitOpen] = useState(false);
  const [customTimeLimitMinutes, setCustomTimeLimitMinutes] = useState("");
  const [timeLimitError, setTimeLimitError] = useState<string | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [selectedPlaylistId, setSelectedPlaylistId] = useState<string | null>(null);
  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const [renameDraft, setRenameDraft] = useState("");
  const [newPlaylistName, setNewPlaylistName] = useState("");
  const [manualVideoSource, setManualVideoSource] = useState("");
  const [aiQuery, setAiQuery] = useState("");
  const [aiResults, setAiResults] = useState<AiSearchCandidate[]>([]);
  const [selectedAiIds, setSelectedAiIds] = useState<string[]>([]);
  const [aiWarning, setAiWarning] = useState<string | null>(null);
  const [activePlayback, setActivePlayback] = useState(bootstrap.playback);
  const [avatarSourceFile, setAvatarSourceFile] = useState<File | null>(null);
  const [avatarTargetChildId, setAvatarTargetChildId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [draggedVideoIndex, setDraggedVideoIndex] = useState<number | null>(null);
  const [dropTargetVideoIndex, setDropTargetVideoIndex] = useState<number | null>(null);
  const previousEditedPlaylistIdRef = useRef<string | null>(null);
  const playlistRequestIdRef = useRef(0);

  const clearOptimisticAvatarUrl = useCallback(() => {
    if (optimisticAvatarUrlRef.current) {
      URL.revokeObjectURL(optimisticAvatarUrlRef.current);
      optimisticAvatarUrlRef.current = null;
    }
  }, []);

  const loadPlaylists = useCallback(async () => {
    if (!selectedChild?.id) {
      startTransition(() => {
        setPlaylists([]);
        setPlaylistsLoading(false);
        setSelectedPlaylistId(null);
        setIsEditorOpen(false);
      });
      return;
    }

    const requestId = ++playlistRequestIdRef.current;
    setPlaylistsLoading(true);

    try {
      const data = await apiRequest<{ playlists: Playlist[] }>(
        `/api/playlists?childId=${encodeURIComponent(selectedChild.id)}`
      );

      if (requestId !== playlistRequestIdRef.current) {
        return;
      }

      startTransition(() => {
        setPlaylists(data.playlists);
        setSelectedPlaylistId((current) => (current && data.playlists.some((playlist) => playlist.id === current) ? current : null));
      });
    } catch (loadError) {
      if (requestId !== playlistRequestIdRef.current) {
        return;
      }

      startTransition(() => {
        setPlaylists([]);
        setError(loadError instanceof Error ? loadError.message : "Unable to load playlists.");
      });
    } finally {
      if (requestId === playlistRequestIdRef.current) {
        setPlaylistsLoading(false);
      }
    }
  }, [selectedChild?.id]);

  useEffect(() => {
    void loadPlaylists();
  }, [loadPlaylists]);

  useEffect(() => {
    setActivePlayback(bootstrap.playback);
  }, [bootstrap.playback]);

  useEffect(() => {
    setAppMode(bootstrap.appMode);
    setChildModeChildId(bootstrap.childModeChildId);
    setChildren(bootstrap.children);
    setSelectedChildId(bootstrap.selectedChildId ?? bootstrap.children[0]?.id ?? null);
  }, [bootstrap.appMode, bootstrap.childModeChildId, bootstrap.children, bootstrap.selectedChildId]);

  useEffect(() => {
    const pendingError = readDashboardError();
    if (pendingError) {
      setError(pendingError);
    }
  }, []);

  useEffect(() => () => clearOptimisticAvatarUrl(), [clearOptimisticAvatarUrl]);

  useEffect(() => {
    setSelectedPlaylistId(null);
    setIsEditorOpen(false);
    setRenameDraft("");
    setManualVideoSource("");
    setAiQuery("");
    setAiResults([]);
    setSelectedAiIds([]);
    setAiWarning(null);
  }, [activeChildId]);

  useEffect(() => {
    if (!isChildMode) {
      return;
    }

    setMenuOpen(false);
    setCreatePlaylistOpen(false);
    setDeletePlaylistOpen(false);
    setLogoutConfirmOpen(false);
    setChildModePickerOpen(false);
    closePlaylistStartSheet();
    setSelectedPlaylistId(null);
    setIsEditorOpen(false);
    setRenameDraft("");
  }, [isChildMode]);

  useEffect(() => {
    const editedPlaylistId = isEditorOpen ? selectedPlaylistId : null;

    if (editedPlaylistId && previousEditedPlaylistIdRef.current !== editedPlaylistId) {
      setAiQuery("");
    }

    previousEditedPlaylistIdRef.current = editedPlaylistId;
  }, [isEditorOpen, selectedPlaylistId]);

  useEffect(() => {
    if (!lightboxVideo) {
      return;
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setLightboxVideo(null);
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [lightboxVideo]);

  useEffect(() => {
    if (!playlistStartTarget) {
      return;
    }

    const html = document.documentElement;
    const body = document.body;
    const previousHtmlOverflow = html.style.overflow;
    const previousHtmlHeight = html.style.height;
    const previousBodyOverflow = body.style.overflow;
    const previousBodyHeight = body.style.height;
    const previousBodyOverscrollBehavior = body.style.overscrollBehavior;

    html.style.overflow = "hidden";
    html.style.height = "var(--zoetube-viewport-height)";
    body.style.overflow = "hidden";
    body.style.height = "var(--zoetube-viewport-height)";
    body.style.overscrollBehavior = "none";

    return () => {
      html.style.overflow = previousHtmlOverflow;
      html.style.height = previousHtmlHeight;
      body.style.overflow = previousBodyOverflow;
      body.style.height = previousBodyHeight;
      body.style.overscrollBehavior = previousBodyOverscrollBehavior;
    };
  }, [playlistStartTarget]);

  const selectedPlaylist = useMemo(
    () => (selectedPlaylistId ? playlists.find((playlist) => playlist.id === selectedPlaylistId) ?? null : null),
    [playlists, selectedPlaylistId]
  );

  const syncPlaylists = useCallback(
    (nextPlaylists: Playlist[], preferredSelectedId?: string | null) => {
      const resolvedSelectedId =
        preferredSelectedId && nextPlaylists.some((playlist) => playlist.id === preferredSelectedId)
          ? preferredSelectedId
          : nextPlaylists.some((playlist) => playlist.id === selectedPlaylistId)
            ? selectedPlaylistId
            : null;

      startTransition(() => {
        setPlaylists(nextPlaylists);
        setSelectedPlaylistId(resolvedSelectedId);
      });

      if (resolvedSelectedId) {
        setIsEditorOpen(true);
      } else {
        setIsEditorOpen(false);
      }

      if (resolvedSelectedId && resolvedSelectedId !== selectedPlaylistId) {
        const resolvedPlaylist = nextPlaylists.find((playlist) => playlist.id === resolvedSelectedId);
        setRenameDraft(resolvedPlaylist?.name ?? "");
      } else if (!resolvedSelectedId) {
        setRenameDraft("");
      }
    },
    [selectedPlaylistId]
  );

  useEffect(() => {
    let cancelled = false;
    const videoIds = Array.from(
      new Set([
        ...(selectedPlaylist?.videos.map((video) => video.youtubeVideoId) ?? []),
        ...aiResults.map((candidate) => candidate.youtubeVideoId)
      ])
    );

    if (videoIds.length === 0) {
      void Promise.resolve().then(() => {
        if (!cancelled) {
          setChannelLinks({});
        }
      });
    } else {
      void apiRequest<{ channelLinks: Record<string, string> }>("/api/youtube/channels-by-video", {
        method: "POST",
        body: JSON.stringify({
          videoIds
        })
      })
        .then((response) => {
          if (!cancelled) {
            setChannelLinks(response.channelLinks);
          }
        })
        .catch(() => {
          if (!cancelled) {
            setChannelLinks({});
          }
        });
    }

    return () => {
      cancelled = true;
    };
  }, [aiResults, selectedPlaylist]);

  async function withProtectedAction(action: () => Promise<void>) {
    await action();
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

  async function selectChildAction(childId: string) {
    if (childId === selectedChildId) {
      return;
    }

    const previousChildId = selectedChildId;
    const nextChild = children.find((child) => child.id === childId);

    startTransition(() => {
      setError(null);
      setSelectedChildId(childId);
      setSelectedPlaylistId(null);
      setIsEditorOpen(false);
      setPlaylists([]);
      setPlaylistsLoading(true);
    });

    if (nextChild) {
      applyAppTheme(nextChild.theme);
    }

    try {
      await apiRequest(`/api/children/${childId}/select`, {
        method: "POST"
      });
      await onRefresh();
    } catch (actionError) {
      startTransition(() => {
        setSelectedChildId(previousChildId);
        setError(actionError instanceof Error ? actionError.message : "Unable to switch child profile.");
      });
      const previousChild = children.find((child) => child.id === previousChildId);
      if (previousChild) {
        applyAppTheme(previousChild.theme);
      }
    }
  }

  function openAvatarPickerForChild(childId: string) {
    setError(null);
    setAvatarTargetChildId(childId);
    avatarInputRef.current?.click();
  }

  function handleAvatarFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0] ?? null;
    event.target.value = "";

    if (!file) {
      return;
    }

    setError(null);

    if (!avatarTargetChildId) {
      return;
    }

    if (!isSupportedChildAvatarSourceType(file.type)) {
      setError("Choose a PNG, JPG, or WebP image.");
      return;
    }

    if (file.size > CHILD_AVATAR_SOURCE_LIMIT_BYTES) {
      setError("Avatar images must be 2MB or smaller.");
      return;
    }

    setAvatarSourceFile(file);
  }

  async function saveAvatar(blob: Blob) {
    if (!avatarTargetChildId) {
      return;
    }

    const targetChildId = avatarTargetChildId;
    const previousChildren = children;
    const optimisticAvatarUrl = URL.createObjectURL(blob);
    clearOptimisticAvatarUrl();
    optimisticAvatarUrlRef.current = optimisticAvatarUrl;

    startTransition(() => {
      setChildren((current) =>
        current.map((child) => (child.id === targetChildId ? { ...child, avatarUrl: optimisticAvatarUrl } : child))
      );
    });
    setIsBusy(true);
    setBusyAction("avatar");
    setError(null);

    try {
      const formData = new FormData();
      formData.set("avatar", new File([blob], "avatar.webp", { type: CHILD_AVATAR_OUTPUT_MIME_TYPE }));
      const response = await apiRequest<SettingsResponse>(`/api/children/${targetChildId}/avatar`, {
        method: "POST",
        body: formData
      });

      clearOptimisticAvatarUrl();
      startTransition(() => {
        setChildren((current) =>
          current.map((child) => (child.id === targetChildId ? { ...child, avatarUrl: response.avatarUrl } : child))
        );
        setAvatarSourceFile(null);
        setAvatarTargetChildId(null);
      });
    } catch (actionError) {
      clearOptimisticAvatarUrl();
      startTransition(() => {
        setChildren(previousChildren);
        setError(actionError instanceof Error ? actionError.message : "Unable to save avatar.");
      });
    } finally {
      setIsBusy(false);
      setBusyAction(null);
    }
  }

  async function createPlaylistAction() {
    if (!selectedChild?.id) {
      setError("Create a child profile before adding playlists.");
      return;
    }

    const trimmedName = newPlaylistName.trim();
    if (!trimmedName) {
      return;
    }

    const previousPlaylists = playlists;
    const previousSelectedPlaylistId = selectedPlaylistId;
    const previousName = newPlaylistName;
    const optimisticPlaylist: Playlist = {
      id: crypto.randomUUID(),
      name: trimmedName,
      sortOrder: playlists.length,
      videoCount: 0,
      videos: []
    };
    const optimisticPlaylists = reindexPlaylists([...playlists, optimisticPlaylist]);
    const optimisticSelectedPlaylistId = optimisticPlaylist.id;

    startTransition(() => {
      setError(null);
      setPlaylists(optimisticPlaylists);
      setCreatePlaylistOpen(false);
      setNewPlaylistName("");
      setSelectedPlaylistId(optimisticSelectedPlaylistId);
    });
    setIsEditorOpen(true);
    setRenameDraft(trimmedName);

    setIsBusy(true);
    setBusyAction("create-playlist");

    try {
      await withProtectedAction(async () => {
        const response = await apiRequest<{ playlists: Playlist[] }>("/api/playlists", {
          method: "POST",
          body: JSON.stringify({ childId: selectedChild.id, name: trimmedName })
        });

        syncPlaylists(response.playlists, response.playlists.at(-1)?.id ?? null);
      });
    } catch (actionError) {
      startTransition(() => {
        setPlaylists(previousPlaylists);
        setCreatePlaylistOpen(true);
        setSelectedPlaylistId(previousSelectedPlaylistId);
        setNewPlaylistName(previousName);
        setError(actionError instanceof Error ? actionError.message : "Action failed.");
      });
      setIsEditorOpen(Boolean(previousSelectedPlaylistId));
      setRenameDraft(previousSelectedPlaylistId ? renameValue : "");
    } finally {
      setIsBusy(false);
      setBusyAction(null);
    }
  }

  async function addManualVideoAction() {
    if (!selectedPlaylist) {
      return;
    }

    const trimmedSource = manualVideoSource.trim();
    if (trimmedSource.length < 3) {
      return;
    }

    let youtubeVideoId: string;
    try {
      youtubeVideoId = extractYoutubeVideoId(trimmedSource);
    } catch (actionError) {
      setError(actionError instanceof Error ? actionError.message : INVALID_YOUTUBE_SOURCE_ERROR);
      return;
    }

    if (selectedPlaylist.videos.some((video) => video.youtubeVideoId === youtubeVideoId)) {
      setError("That video is already approved in this playlist.");
      return;
    }

    const previousPlaylists = playlists;
    const previousSource = manualVideoSource;
    const optimisticVideo = buildOptimisticPlaylistVideo(
      {
        youtubeVideoId,
        title: "Loading video details...",
        channelTitle: "Fetching channel...",
        description: "",
        thumbnailUrl: `https://i.ytimg.com/vi/${youtubeVideoId}/mqdefault.jpg`,
        durationSeconds: null
      },
      selectedPlaylist.videos.length
    );
    const optimisticPlaylists = playlists.map((playlist) =>
      playlist.id === selectedPlaylist.id
        ? {
            ...playlist,
            videoCount: playlist.videoCount + 1,
            videos: [...playlist.videos, optimisticVideo]
          }
        : playlist
    );

    startTransition(() => {
      setError(null);
      setPlaylists(optimisticPlaylists);
      setManualVideoSource("");
    });
    setIsBusy(true);
    setBusyAction("manual-add");

    try {
      await withProtectedAction(async () => {
        const response = await apiRequest<{
          addedCount: number;
          skippedCount: number;
          playlists: Playlist[];
        }>(`/api/playlists/${selectedPlaylist.id}/videos/manual`, {
          method: "POST",
          body: JSON.stringify({ source: trimmedSource })
        });

        if (response.skippedCount > 0) {
          throw new Error("That video is already approved in this playlist.");
        }

        syncPlaylists(response.playlists, selectedPlaylist.id);
      });
    } catch (actionError) {
      startTransition(() => {
        setPlaylists(previousPlaylists);
        setManualVideoSource(previousSource);
        setError(actionError instanceof Error ? actionError.message : "Action failed.");
      });
    } finally {
      setIsBusy(false);
      setBusyAction(null);
    }
  }

  async function searchWithAiAction() {
    await runAction(async () => {
      await withProtectedAction(async () => {
        const response = await apiRequest<{
          runId: string;
          candidates: AiSearchCandidate[];
          warning?: string | null;
        }>("/api/ai/video-search", {
          method: "POST",
          body: JSON.stringify({
            playlistId: selectedPlaylist?.id,
            query: aiQuery.trim()
          })
        });
        setAiResults(response.candidates);
        setSelectedAiIds(response.candidates.map((candidate) => candidate.youtubeVideoId));
        setAiWarning(response.warning ?? null);
      });
    }, "ai-search");
  }

  async function reorderPlaylistVideosAction(fromIndex: number, toIndex: number) {
    if (!selectedPlaylist || fromIndex === toIndex) {
      return;
    }

    const previousPlaylists = playlists;
    const reorderedVideos = [...selectedPlaylist.videos];
    const [movedVideo] = reorderedVideos.splice(fromIndex, 1);
    reorderedVideos.splice(toIndex, 0, movedVideo);

    const optimisticPlaylists = playlists.map((playlist) =>
      playlist.id === selectedPlaylist.id
        ? {
            ...playlist,
            videos: reorderedVideos.map((video, index) => ({
              ...video,
              sortOrder: index
            }))
          }
        : playlist
    );

    startTransition(() => {
      setError(null);
      setPlaylists(optimisticPlaylists);
    });
    setIsBusy(true);
    setBusyAction("reorder-video");

    try {
      await withProtectedAction(async () => {
        const response = await apiRequest<{ playlists: Playlist[] }>(`/api/playlists/${selectedPlaylist.id}/videos/order`, {
          method: "PATCH",
          body: JSON.stringify({ orderedIds: reorderedVideos.map((video) => video.id) })
        });

        syncPlaylists(response.playlists, selectedPlaylist.id);
      });
    } catch (actionError) {
      startTransition(() => {
        setPlaylists(previousPlaylists);
        setError(actionError instanceof Error ? actionError.message : "Action failed.");
      });
    } finally {
      setIsBusy(false);
      setBusyAction(null);
    }
  }

  async function deletePlaylistVideoAction(videoId: string) {
    if (!selectedPlaylist) {
      return;
    }

    const previousPlaylists = playlists;
    const optimisticPlaylists = playlists.map((playlist) => {
      if (playlist.id !== selectedPlaylist.id) {
        return playlist;
      }

      const nextVideos = reindexVideos(playlist.videos.filter((video) => video.id !== videoId));
      return {
        ...playlist,
        videoCount: nextVideos.length,
        videos: nextVideos
      };
    });

    startTransition(() => {
      setError(null);
      setPlaylists(optimisticPlaylists);
    });
    setIsBusy(true);
    setBusyAction(`delete-video-${videoId}`);

    try {
      await withProtectedAction(async () => {
        const response = await apiRequest<{ playlists: Playlist[] }>(`/api/playlists/${selectedPlaylist.id}/videos/${videoId}`, {
          method: "DELETE"
        });

        syncPlaylists(response.playlists, selectedPlaylist.id);
      });
    } catch (actionError) {
      startTransition(() => {
        setPlaylists(previousPlaylists);
        setError(actionError instanceof Error ? actionError.message : "Action failed.");
      });
    } finally {
      setIsBusy(false);
      setBusyAction(null);
    }
  }

  async function reorderPlaylistsAction(fromIndex: number, toIndex: number) {
    if (
      !selectedChild?.id ||
      fromIndex === toIndex ||
      fromIndex < 0 ||
      toIndex < 0 ||
      fromIndex >= playlists.length ||
      toIndex >= playlists.length
    ) {
      return;
    }

    const previousPlaylists = playlists;
    const reorderedPlaylists = [...playlists];
    const [movedPlaylist] = reorderedPlaylists.splice(fromIndex, 1);
    reorderedPlaylists.splice(toIndex, 0, movedPlaylist);
    const optimisticPlaylists = reindexPlaylists(reorderedPlaylists);

    startTransition(() => {
      setError(null);
      setPlaylists(optimisticPlaylists);
    });
    setIsBusy(true);
    setBusyAction("reorder-playlist");

    try {
      await withProtectedAction(async () => {
        const response = await apiRequest<{ playlists: Playlist[] }>("/api/playlists", {
          method: "PATCH",
          body: JSON.stringify({ childId: selectedChild.id, orderedIds: optimisticPlaylists.map((playlist) => playlist.id) })
        });

        syncPlaylists(response.playlists, selectedPlaylistId);
      });
    } catch (actionError) {
      startTransition(() => {
        setPlaylists(previousPlaylists);
        setError(actionError instanceof Error ? actionError.message : "Action failed.");
      });
    } finally {
      setIsBusy(false);
      setBusyAction(null);
    }
  }

  async function renameSelectedPlaylistAction() {
    if (!selectedPlaylist) {
      return;
    }

    const trimmedName = renameValue.trim();
    if (!trimmedName) {
      return;
    }

    const previousPlaylists = playlists;
    const previousRenameValue = renameValue;
    const optimisticPlaylists = playlists.map((playlist) =>
      playlist.id === selectedPlaylist.id
        ? {
            ...playlist,
            name: trimmedName
          }
        : playlist
    );

    startTransition(() => {
      setError(null);
      setPlaylists(optimisticPlaylists);
      setRenameDraft(trimmedName);
    });
    setIsBusy(true);
    setBusyAction("rename-playlist");

    try {
      await withProtectedAction(async () => {
        const response = await apiRequest<{ playlists: Playlist[] }>(`/api/playlists/${selectedPlaylist.id}`, {
          method: "PATCH",
          body: JSON.stringify({ name: trimmedName })
        });

        syncPlaylists(response.playlists, selectedPlaylist.id);
        setRenameDraft(trimmedName);
      });
    } catch (actionError) {
      startTransition(() => {
        setPlaylists(previousPlaylists);
        setRenameDraft(previousRenameValue);
        setError(actionError instanceof Error ? actionError.message : "Action failed.");
      });
    } finally {
      setIsBusy(false);
      setBusyAction(null);
    }
  }

  async function deleteSelectedPlaylistAction() {
    if (!selectedPlaylist) {
      return;
    }

    const previousPlaylists = playlists;
    const previousSelectedPlaylistId = selectedPlaylistId;
    const previousRenameValue = renameValue;
    const previousActivePlayback = activePlayback;
    const nextPlaylists = reindexPlaylists(playlists.filter((playlist) => playlist.id !== selectedPlaylist.id));
    const fallbackSelectedPlaylistId = nextPlaylists[selectedIndex]?.id ?? nextPlaylists[selectedIndex - 1]?.id ?? null;

    startTransition(() => {
      setError(null);
      setDeletePlaylistOpen(false);
      setPlaylists(nextPlaylists);
      setSelectedPlaylistId(fallbackSelectedPlaylistId);
    });
    setRenameDraft(nextPlaylists.find((playlist) => playlist.id === fallbackSelectedPlaylistId)?.name ?? "");

    if (previousActivePlayback?.playlistId === selectedPlaylist.id) {
      setActivePlayback(null);
    }

    setIsBusy(true);
    setBusyAction("delete-playlist");

    try {
      await withProtectedAction(async () => {
        const response = await apiRequest<{ playlists: Playlist[] }>(`/api/playlists/${selectedPlaylist.id}`, {
          method: "DELETE"
        });

        syncPlaylists(response.playlists, fallbackSelectedPlaylistId);
      });
    } catch (actionError) {
      startTransition(() => {
        setPlaylists(previousPlaylists);
        setSelectedPlaylistId(previousSelectedPlaylistId);
        setError(actionError instanceof Error ? actionError.message : "Action failed.");
      });
      setRenameDraft(previousRenameValue);
      setActivePlayback(previousActivePlayback);
    } finally {
      setIsBusy(false);
      setBusyAction(null);
    }
  }

  async function addSelectedVideosAction() {
    if (!selectedPlaylist) {
      return;
    }

    const selectedCandidates = aiResults.filter((candidate) => selectedAiIds.includes(candidate.youtubeVideoId));
    const existingVideoIds = new Set(selectedPlaylist.videos.map((video) => video.youtubeVideoId));
    const videosToAdd = selectedCandidates.filter((candidate) => !existingVideoIds.has(candidate.youtubeVideoId));

    if (videosToAdd.length === 0) {
      setError("Those videos are already approved in this playlist.");
      return;
    }

    const previousPlaylists = playlists;
    const previousAiResults = aiResults;
    const previousSelectedAiIds = selectedAiIds;
    const previousAiWarning = aiWarning;
    const optimisticVideos = videosToAdd.map((candidate, index) =>
      buildOptimisticPlaylistVideo(
        {
          youtubeVideoId: candidate.youtubeVideoId,
          title: candidate.title,
          channelTitle: candidate.channelTitle,
          description: candidate.description,
          thumbnailUrl: candidate.thumbnailUrl,
          durationSeconds: candidate.durationSeconds
        },
        selectedPlaylist.videos.length + index
      )
    );
    const optimisticPlaylists = playlists.map((playlist) =>
      playlist.id === selectedPlaylist.id
        ? {
            ...playlist,
            videoCount: playlist.videoCount + optimisticVideos.length,
            videos: [...playlist.videos, ...optimisticVideos]
          }
        : playlist
    );

    startTransition(() => {
      setError(null);
      setPlaylists(optimisticPlaylists);
      setAiResults([]);
      setSelectedAiIds([]);
      setAiWarning(null);
    });
    setIsBusy(true);
    setBusyAction("add-videos");

    try {
      await withProtectedAction(async () => {
        const response = await apiRequest<{
          playlists: Playlist[];
          result: {
            addedCount: number;
            skippedCount: number;
          };
        }>(`/api/playlists/${selectedPlaylist.id}/videos/bulk`, {
          method: "POST",
          body: JSON.stringify({
            videos: videosToAdd.map((candidate) => ({
              youtubeVideoId: candidate.youtubeVideoId,
              title: candidate.title,
              channelTitle: candidate.channelTitle,
              description: candidate.description,
              thumbnailUrl: candidate.thumbnailUrl,
              durationSeconds: candidate.durationSeconds
            }))
          })
        });

        syncPlaylists(response.playlists, selectedPlaylist.id);
      });
    } catch (actionError) {
      startTransition(() => {
        setPlaylists(previousPlaylists);
        setAiResults(previousAiResults);
        setSelectedAiIds(previousSelectedAiIds);
        setAiWarning(previousAiWarning);
        setError(actionError instanceof Error ? actionError.message : "Action failed.");
      });
    } finally {
      setIsBusy(false);
      setBusyAction(null);
    }
  }

  function openPlaylistStartSheet(playlist: Playlist) {
    if (playlist.videos.length === 0) {
      setError("Add at least one approved video before starting playback.");
      return;
    }

    if (!selectedChild?.id) {
      setError("Create a child profile before starting playback.");
      return;
    }

    setError(null);
    setTimeLimitError(null);
    setCustomTimeLimitOpen(false);
    setCustomTimeLimitMinutes("");
    setPendingStartSelection(null);
    setPlaylistStartSettings(null);
    setPlaylistStartSettingsLoading(true);
    setPlaylistStartTarget(playlist);

    void loadChildSettings(selectedChild.id)
      .then((settings) => {
        setPlaylistStartSettings(settings);
      })
      .catch((settingsError) => {
        setError(settingsError instanceof Error ? settingsError.message : "Unable to load daily watch settings.");
      })
      .finally(() => {
        setPlaylistStartSettingsLoading(false);
      });
  }

  function closePlaylistStartSheet() {
    setPlaylistStartTarget(null);
    setPlaylistStartSettings(null);
    setPendingStartSelection(null);
    setTimeLimitError(null);
    setCustomTimeLimitOpen(false);
    setCustomTimeLimitMinutes("");
  }

  function shouldPromptForDailyOverride(requestedTimeLimitMinutes: number | null) {
    if (!playlistStartSettings?.dailyWatch.enabled) {
      return false;
    }

    if (requestedTimeLimitMinutes === null) {
      return true;
    }

    return requestedTimeLimitMinutes * 60 > playlistStartSettings.dailyWatch.remainingSeconds;
  }

  function chooseStartSelection(requestedTimeLimitMinutes: number | null, label: string) {
    if (!playlistStartTarget) {
      return;
    }

    setTimeLimitError(null);

    if (shouldPromptForDailyOverride(requestedTimeLimitMinutes)) {
      setPendingStartSelection({
        label,
        requestedTimeLimitMinutes
      });
      return;
    }

    void startPlaylistPlayback(playlistStartTarget, requestedTimeLimitMinutes, false);
  }

  async function startPlaylistPlayback(
    playlist: Playlist,
    requestedTimeLimitMinutes: number | null = null,
    dailyLimitOverride = false
  ) {
    if (playlist.videos.length === 0) {
      setError("Add at least one approved video before starting playback.");
      return;
    }

    const shouldLockStandaloneLandscape = isStandaloneDisplayMode();
    if (shouldLockStandaloneLandscape) {
      void lockLandscapeOrientation().catch(() => undefined);
    }

    let playbackSettings = playlistStartSettings;
    if (!isChildMode && selectedChild?.id && (!playbackSettings || playbackSettings.childId !== selectedChild.id)) {
      try {
        playbackSettings = await loadChildSettings(selectedChild.id);
        setPlaylistStartSettings(playbackSettings);
      } catch (settingsError) {
        if (shouldLockStandaloneLandscape) {
          unlockOrientation();
        }
        setError(settingsError instanceof Error ? settingsError.message : "Unable to load daily watch settings.");
        return;
      }
    }

    const startIndex = pickPlaybackStartIndex(playlist.videos.length);
    const effectiveTimeLimitSeconds = resolveDashboardEffectiveTimeLimitSeconds(
      requestedTimeLimitMinutes,
      dailyLimitOverride,
      playbackSettings
    );
    const optimisticPlayback = buildOptimisticPlaybackSession(playlist, startIndex, {
      dailyLimitOverride,
      dailyLimitWindowEndsAt: playbackSettings?.dailyWatch.windowEndsAt ?? null,
      dailyLimitWindowStartedAt: playbackSettings?.dailyWatch.windowStartedAt ?? null,
      effectiveTimeLimitSeconds,
      requestedTimeLimitMinutes
    });

    setError(null);
    closePlaylistStartSheet();
    setActivePlayback(optimisticPlayback);
    writePendingOptimisticPlayback(optimisticPlayback);
    if (shouldPlayTimeLimitSound(playbackSettings?.timeLimitEndBehavior ?? bootstrap.timeLimitEndBehavior)) {
      void primeGoodbyeSound();
    }
    if (!shouldLockStandaloneLandscape) {
      writePendingChildFullscreenRequest();
      void requestAppFullscreen().catch(() => undefined);
    }
    router.push("/player");

    void apiRequest<{ playback: BootstrapResponse["playback"] }>("/api/playback/select-playlist", {
      method: "POST",
      body: JSON.stringify({
        dailyLimitOverride,
        dailyWatchResetTimezone: getBrowserTimeZone(),
        playlistId: playlist.id,
        requestedTimeLimitMinutes,
        startIndex,
        timeLimitMinutes: requestedTimeLimitMinutes
      })
    }).catch((actionError) => {
      const message = actionError instanceof Error ? actionError.message : "Unable to start playback.";
      writeFailedOptimisticPlayback(optimisticPlayback, message);
      writeDashboardError(message);
    });
  }

  function startCustomTimeLimitPlayback() {
    if (playlistStartSettingsLoading) {
      return;
    }

    const minutes = Number(customTimeLimitMinutes);

    if (!Number.isInteger(minutes) || minutes < 1 || minutes > MAX_CUSTOM_TIME_LIMIT_MINUTES) {
      setTimeLimitError(`Enter a whole number from 1 to ${MAX_CUSTOM_TIME_LIMIT_MINUTES} minutes.`);
      return;
    }

    if (!playlistStartTarget) {
      return;
    }

    chooseStartSelection(minutes, `${minutes}m custom`);
  }

  function toggleAiSelection(videoId: string) {
    setSelectedAiIds((current) =>
      current.includes(videoId) ? current.filter((id) => id !== videoId) : [...current, videoId]
    );
  }

  function buildSettingsRequestUrl(childId: string) {
    const params = new URLSearchParams({
      childId,
      timezone: getBrowserTimeZone()
    });

    return `/api/settings?${params.toString()}`;
  }

  async function loadChildSettings(childId: string) {
    return apiRequest<SettingsResponse>(buildSettingsRequestUrl(childId));
  }

  async function enterChildModeAction(childId: string) {
    const previousAppMode = appMode;
    const previousChildModeChildId = childModeChildId;
    const nextChild = children.find((child) => child.id === childId) ?? null;

    setError(null);
    setChildModePickerOpen(false);
    setAppMode("child");
    setChildModeChildId(childId);
    setSelectedPlaylistId(null);
    setIsEditorOpen(false);
    setRenameDraft("");

    if (nextChild) {
      applyAppTheme(nextChild.theme);
    }

    try {
      await apiRequest("/api/child-mode/enter", {
        method: "POST",
        body: JSON.stringify({ childId })
      });
      await onRefresh();
    } catch (actionError) {
      setAppMode(previousAppMode);
      setChildModeChildId(previousChildModeChildId);
      const previousChild = children.find((child) => child.id === previousChildModeChildId)
        ?? children.find((child) => child.id === selectedChildId)
        ?? null;

      if (previousChild) {
        applyAppTheme(previousChild.theme);
      }

      setError(actionError instanceof Error ? actionError.message : "Unable to switch into Child Mode.");
    }
  }

  async function exitChildModeAction() {
    const previousAppMode = appMode;
    const previousChildModeChildId = childModeChildId;
    const previousTheme = selectedChild?.theme ?? bootstrap.theme;
    const nextParentChild = children.find((child) => child.id === selectedChildId) ?? null;

    setChildModePasscodeOpen(false);
    setError(null);
    setAppMode("parent");
    setChildModeChildId(null);

    if (nextParentChild) {
      applyAppTheme(nextParentChild.theme);
    }

    try {
      await apiRequest("/api/child-mode/exit", { method: "POST" });
      await onRefresh();
    } catch (actionError) {
      setAppMode(previousAppMode);
      setChildModeChildId(previousChildModeChildId);
      applyAppTheme(previousTheme);
      setError(actionError instanceof Error ? actionError.message : "Unable to return to Parent Mode.");
    }
  }

  function handlePlaylistStartAction(playlist: Playlist) {
    if (isChildMode) {
      void startPlaylistPlayback(playlist, null, false);
      return;
    }

    openPlaylistStartSheet(playlist);
  }

  async function logoutAction() {
    const previousBootstrap = bootstrap;
    setMenuOpen(false);
    setLogoutConfirmOpen(false);
    writeLoadingShellHint({
      hasChildSelector: false,
      mode: "auth",
      theme: bootstrap.theme
    });
    onBootstrapUpdate({
      ...bootstrap,
      authenticated: false,
      playback: null
    });
    setError(null);
    setIsBusy(true);
    setBusyAction("logout");

    try {
      await apiRequest("/api/auth/logout", { method: "POST" });
      await onRefresh();
    } catch (actionError) {
      onBootstrapUpdate(previousBootstrap);
      setError(actionError instanceof Error ? actionError.message : "Action failed.");
    } finally {
      setIsBusy(false);
      setBusyAction(null);
    }
  }

  return (
    <section className="grid w-full box-border gap-6 px-3 pb-10 pt-5 sm:px-4 md:px-6">
      {lightboxVideo ? (
        <YoutubePreviewLightbox
          onClose={() => setLightboxVideo(null)}
          title={lightboxVideo.title}
          videoId={lightboxVideo.youtubeVideoId}
        />
      ) : null}

      <input
        accept={CHILD_AVATAR_SOURCE_MIME_TYPES.join(",")}
        className="hidden"
        onChange={handleAvatarFileChange}
        ref={avatarInputRef}
        type="file"
      />

      <PasscodeDialog
        open={childModePasscodeOpen}
        title="Return to Parent Mode"
        description="Parent passcode is required to leave Child Mode."
        onClose={() => setChildModePasscodeOpen(false)}
        onUnlocked={exitChildModeAction}
      />

      {childModePickerOpen ? (
        <div
          className="fixed left-0 top-0 z-50 grid h-[var(--zoetube-viewport-height)] w-screen place-items-center overflow-y-auto bg-[color:color-mix(in_oklab,var(--color-ink)_65%,black)]/60 p-5 backdrop-blur-sm"
          onClick={() => setChildModePickerOpen(false)}
        >
          <div
            className="panel my-auto w-full max-w-2xl max-h-[calc(var(--zoetube-viewport-height)-2.5rem)] overflow-y-auto"
            onClick={(event) => event.stopPropagation()}
          >
            <h2 className="font-display text-4xl text-[var(--color-ink)]">Switch to Child Mode</h2>
            <p className="mt-3 text-sm text-[color:color-mix(in_oklab,var(--color-ink)_72%,white)]">
              Choose which child should use the locked-down playlist view.
            </p>

            <div className="mt-6 flex flex-wrap justify-center gap-4">
              {children.map((child) => (
                <button
                  className="group flex min-w-[6.5rem] max-w-[8rem] flex-col items-center gap-3 rounded-[1.8rem] border border-white/70 bg-white/70 px-4 py-4 text-center transition hover:-translate-y-0.5 hover:border-[var(--color-sun)] hover:shadow-lg"
                  key={child.id}
                  onClick={() => void enterChildModeAction(child.id)}
                  type="button"
                >
                  <ChildAvatar
                    avatarUrl={child.avatarUrl}
                    className="size-20 transition group-hover:border-[var(--color-sun)]"
                    fallbackClassName="text-4xl"
                    name={child.name}
                  />
                  <span className="text-sm font-semibold leading-5 text-[var(--color-ink)]">{child.name}</span>
                </button>
              ))}
            </div>

            <div className="mt-6 flex justify-end gap-3">
              <button className="button-secondary" onClick={() => setChildModePickerOpen(false)} type="button">
                Cancel
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {!isChildMode && createPlaylistOpen ? (
        <div
          className="fixed left-0 top-0 z-50 grid h-[var(--zoetube-viewport-height)] w-screen place-items-center overflow-y-auto bg-[color:color-mix(in_oklab,var(--color-ink)_65%,black)]/60 p-5 backdrop-blur-sm"
          onClick={() => setCreatePlaylistOpen(false)}
        >
          <div
            className="panel my-auto w-full max-w-md max-h-[calc(var(--zoetube-viewport-height)-2.5rem)] overflow-y-auto"
            onClick={(event) => event.stopPropagation()}
          >
            <h2 className="font-display text-4xl text-[var(--color-ink)]">Create a playlist</h2>
            <p className="mt-3 text-sm text-[color:color-mix(in_oklab,var(--color-ink)_72%,white)]">
              Pick a name for the next approved-video playlist.
            </p>

            <input
              autoFocus
              className="field mt-6"
              onChange={(event) => setNewPlaylistName(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !isBusy && newPlaylistName.trim().length > 0) {
                  event.preventDefault();
                  void createPlaylistAction();
                }
              }}
              placeholder="Playlist name"
              value={newPlaylistName}
            />

            <div className="mt-6 flex flex-wrap gap-3">
              <button
                className="button-primary"
                disabled={isBusy || newPlaylistName.trim().length === 0}
                onClick={() => void createPlaylistAction()}
                type="button"
              >
                {busyAction === "create-playlist" ? <LoaderCircle className="size-4 animate-spin" /> : <Plus className="size-4" />}
                Create playlist
              </button>
              <button
                className="button-secondary"
                onClick={() => setCreatePlaylistOpen(false)}
                type="button"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {deletePlaylistOpen && selectedPlaylist ? (
        <div
          className="fixed left-0 top-0 z-50 grid h-[var(--zoetube-viewport-height)] w-screen place-items-center overflow-y-auto bg-[color:color-mix(in_oklab,var(--color-ink)_65%,black)]/60 p-5 backdrop-blur-sm"
          onClick={() => setDeletePlaylistOpen(false)}
        >
          <div
            className="panel my-auto w-full max-w-md max-h-[calc(var(--zoetube-viewport-height)-2.5rem)] overflow-y-auto"
            onClick={(event) => event.stopPropagation()}
          >
            <h2 className="font-display text-4xl text-[var(--color-ink)]">Delete &quot;{selectedPlaylist.name}&quot;?</h2>
            <p className="mt-3 text-sm text-[color:color-mix(in_oklab,var(--color-ink)_72%,white)]">
              This removes the playlist and all approved videos inside it. This cannot be undone.
            </p>

            <div className="mt-6 flex flex-wrap gap-3">
              <button
                className="button-secondary text-red-700"
                onClick={() => {
                  setDeletePlaylistOpen(false);
                  void deleteSelectedPlaylistAction();
                }}
                type="button"
              >
                <Trash2 className="size-4" />
                Delete playlist
              </button>
              <button
                className="button-secondary"
                onClick={() => setDeletePlaylistOpen(false)}
                type="button"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {logoutConfirmOpen ? (
        <div
          className="fixed left-0 top-0 z-50 grid h-[var(--zoetube-viewport-height)] w-screen place-items-center overflow-y-auto bg-[color:color-mix(in_oklab,var(--color-ink)_65%,black)]/60 p-5 backdrop-blur-sm"
          onClick={() => setLogoutConfirmOpen(false)}
        >
          <div
            className="panel my-auto w-full max-w-md max-h-[calc(var(--zoetube-viewport-height)-2.5rem)] overflow-y-auto"
            onClick={(event) => event.stopPropagation()}
          >
            <h2 className="font-display text-4xl text-[var(--color-ink)]">Log out?</h2>
            <p className="mt-3 text-sm text-[color:color-mix(in_oklab,var(--color-ink)_72%,white)]">
              This will sign you out of the parent dashboard on this device.
            </p>

            <div className="mt-6 flex flex-wrap gap-3">
              <button
                className="button-secondary text-red-700"
                onClick={() => void logoutAction()}
                type="button"
              >
                Log out
              </button>
              <button
                className="button-secondary"
                onClick={() => setLogoutConfirmOpen(false)}
                type="button"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {playlistStartTarget && typeof document !== "undefined"
        ? createPortal(
            <div
              className="fixed left-0 top-0 z-[70] grid h-[var(--zoetube-viewport-height)] w-screen place-items-center overflow-y-auto bg-[color:color-mix(in_oklab,var(--color-ink)_65%,black)]/60 p-5 backdrop-blur-sm"
              onClick={closePlaylistStartSheet}
            >
              <div
                className="panel my-auto w-full max-w-xl max-h-[calc(var(--zoetube-viewport-height)-2.5rem)] overflow-y-auto"
                onClick={(event) => event.stopPropagation()}
              >
            <p className="badge">Start watching</p>
            <h2 className="mt-4 font-display text-4xl text-[var(--color-ink)]">{playlistStartTarget.name}</h2>
            <p className="mt-3 text-sm text-[color:color-mix(in_oklab,var(--color-ink)_72%,white)]">
              Choose a viewing time limit, or start with no limit.
            </p>

            {!playlistStartSettingsLoading && playlistStartSettings?.dailyWatch.enabled ? (
              <div className="mt-5 rounded-[1.5rem] border border-[rgba(217,76,151,0.14)] bg-white/70 p-4">
                <p className="text-xs font-semibold uppercase tracking-[0.24em] text-[var(--color-sun-deep)]">
                  Daily watch time left
                </p>
                <p
                  className={`mt-2 font-display text-3xl ${
                    (playlistStartSettings?.dailyWatch.remainingSeconds ?? 0) < 0
                      ? "text-[var(--color-danger)]"
                      : "text-[var(--color-ink)]"
                  }`}
                >
                  {formatWatchTimeLeft(playlistStartSettings?.dailyWatch.remainingSeconds ?? 0)}
                </p>
              </div>
            ) : null}

            <div className="mt-6 grid grid-cols-3 gap-3">
              <button
                className="button-primary justify-center"
                disabled={playlistStartSettingsLoading}
                onClick={() => chooseStartSelection(null, "None")}
                type="button"
              >
                None
              </button>
              {TIME_LIMIT_PRESET_MINUTES.map((minutes) => (
                <button
                  className="button-primary justify-center"
                  disabled={playlistStartSettingsLoading}
                  key={minutes}
                  onClick={() => chooseStartSelection(minutes, `${minutes}m`)}
                  type="button"
                >
                  {minutes}m
                </button>
              ))}
              <button
                className="button-primary justify-center"
                disabled={playlistStartSettingsLoading}
                onClick={() => {
                  setPendingStartSelection(null);
                  setTimeLimitError(null);
                  setCustomTimeLimitOpen((current) => !current);
                }}
                type="button"
              >
                Custom
              </button>
            </div>

            {customTimeLimitOpen ? (
              <div className="mt-6 rounded-[1.5rem] border border-[rgba(217,76,151,0.14)] bg-white/70 p-4">
                <label className="grid gap-2">
                  <span className="text-sm font-medium text-[var(--color-ink)]">Custom minutes</span>
                  <input
                    className="field"
                    inputMode="numeric"
                    max={MAX_CUSTOM_TIME_LIMIT_MINUTES}
                    min={1}
                    onChange={(event) => {
                      setTimeLimitError(null);
                      setCustomTimeLimitMinutes(event.target.value.replace(/\D/g, "").slice(0, 3));
                    }}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") {
                        event.preventDefault();
                        startCustomTimeLimitPlayback();
                      }
                    }}
                    placeholder="Example: 15"
                    type="number"
                    value={customTimeLimitMinutes}
                  />
                </label>
                {timeLimitError ? (
                  <p className="mt-3 rounded-2xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                    {timeLimitError}
                  </p>
                ) : null}
                <div className="mt-4 flex flex-wrap gap-3">
                  <button
                    className="button-primary"
                    disabled={playlistStartSettingsLoading || customTimeLimitMinutes.trim().length === 0}
                    onClick={startCustomTimeLimitPlayback}
                    type="button"
                  >
                    Start custom time
                  </button>
                  <button className="button-secondary" onClick={closePlaylistStartSheet} type="button">
                    Cancel
                  </button>
                </div>
              </div>
            ) : null}

            {pendingStartSelection && playlistStartSettings?.dailyWatch.enabled ? (
              <div className="mt-5 rounded-[1.5rem] border border-[rgba(217,76,151,0.2)] bg-[color:color-mix(in_oklab,var(--color-sand)_70%,white)] p-4">
                <p className="text-sm font-semibold text-[var(--color-ink)]">
                  {pendingStartSelection.label} is longer than the daily time left.
                </p>
                <p className="mt-2 text-sm text-[color:color-mix(in_oklab,var(--color-ink)_72%,white)]">
                  Use the remaining daily time, or override the daily limit for this session.
                </p>
                <div className="mt-4 flex flex-col gap-3 sm:flex-row">
                  <button
                    className="button-primary"
                    onClick={() =>
                      void startPlaylistPlayback(
                        playlistStartTarget,
                        pendingStartSelection.requestedTimeLimitMinutes,
                        false
                      )
                    }
                    type="button"
                  >
                    Use daily time left
                  </button>
                  <button
                    className="button-secondary"
                    onClick={() =>
                      void startPlaylistPlayback(
                        playlistStartTarget,
                        pendingStartSelection.requestedTimeLimitMinutes,
                        true
                      )
                    }
                    type="button"
                  >
                    Override daily limit
                  </button>
                </div>
              </div>
            ) : null}
              </div>
            </div>,
            document.body
          )
        : null}

      {!isChildMode && menuOpen ? (
        <button
          aria-label="Close menu"
          className="fixed left-0 top-0 z-40 h-[var(--zoetube-viewport-height)] w-screen cursor-default"
          onClick={() => setMenuOpen(false)}
          type="button"
        />
      ) : null}

      {!isChildMode ? (
        <div className="pointer-events-none fixed inset-x-0 top-0 z-50 flex justify-end pl-[max(env(safe-area-inset-left),0.75rem)] pr-[max(env(safe-area-inset-right),0.75rem)] pt-[max(env(safe-area-inset-top),0.75rem)] sm:pl-[max(env(safe-area-inset-left),1rem)] sm:pr-[max(env(safe-area-inset-right),1rem)] sm:pt-[max(env(safe-area-inset-top),1rem)]">
          <div className="pointer-events-auto relative">
            <button
              aria-expanded={menuOpen}
              aria-haspopup="menu"
              aria-label="Open menu"
              className="inline-flex size-14 shrink-0 items-center justify-center rounded-full border border-[rgba(217,76,151,0.14)] bg-[rgba(255,251,254,0.96)] text-[var(--color-ink)] shadow-[0_12px_24px_rgba(74,41,95,0.1)] transition hover:-translate-y-0.5"
              onClick={() => setMenuOpen((current) => !current)}
              type="button"
            >
              <Menu className="size-6 stroke-[2.2]" />
            </button>

            {menuOpen ? (
              <div
                className="absolute right-0 top-full z-50 mt-3 min-w-40 overflow-hidden rounded-2xl border border-[rgba(217,76,151,0.18)] bg-white shadow-[0_20px_40px_rgba(74,41,95,0.16)]"
                role="menu"
              >
                <button
                  className="block w-full whitespace-nowrap px-4 py-3 text-left text-sm font-medium text-[var(--color-ink)] transition hover:bg-[rgba(255,115,184,0.08)]"
                  onClick={() => {
                    setMenuOpen(false);
                    router.push("/settings");
                  }}
                  role="menuitem"
                  type="button"
                >
                  Settings
                </button>
                <button
                  className="block w-full whitespace-nowrap px-4 py-3 text-left text-sm font-medium text-[var(--color-ink)] transition hover:bg-[rgba(255,115,184,0.08)]"
                  onClick={() => {
                    setMenuOpen(false);
                    setLogoutConfirmOpen(true);
                  }}
                  role="menuitem"
                  type="button"
                >
                  Log out
                </button>
              </div>
            ) : null}
          </div>
        </div>
      ) : null}

      <div className="grid min-w-0 gap-6">
        <div className="flex items-center gap-4 pr-20 pt-1 sm:pr-24">
          {selectedChild ? (
            <ChildAvatar
              avatarUrl={selectedChild.avatarUrl}
              className="size-14 shrink-0 sm:size-16"
              fallbackClassName="text-3xl sm:text-4xl"
              name={selectedChild.name}
            />
          ) : null}
          <h1 className="font-display text-4xl leading-tight text-[var(--color-ink)] sm:text-5xl">{dashboardTitle}</h1>
        </div>

        {!isChildMode && children.length > 1 ? (
          <div className="panel p-3 sm:p-4">
            <div className="flex flex-wrap gap-2 pb-1">
              {children.map((child) => {
                const isSelected = child.id === selectedChild?.id;
                return (
                  <div
                    className={`group relative min-w-[5.75rem] shrink-0 rounded-[1.7rem] px-2 py-3 text-center transition hover:-translate-y-0.5 ${
                      isSelected
                        ? "bg-[color:color-mix(in_oklab,var(--color-sun)_12%,white)] text-[var(--color-ink)] shadow-[0_12px_24px_rgba(74,41,95,0.08)]"
                        : "bg-white/45 text-[var(--color-ink-soft)] hover:bg-white/70 hover:text-[var(--color-ink)]"
                    }`}
                    key={child.id}
                  >
                    <button
                      aria-label={`Select ${child.name}`}
                      className="absolute inset-0 rounded-[1.7rem]"
                      onClick={() => void selectChildAction(child.id)}
                      type="button"
                    />
                    <div className="pointer-events-none relative z-10 flex flex-col items-center gap-2">
                      <ChildAvatar
                        avatarUrl={child.avatarUrl}
                        className={`size-[4.5rem] transition sm:size-20 ${
                          isSelected
                            ? "border-[var(--color-sun)] ring-4 ring-[color:color-mix(in_oklab,var(--color-sun)_24%,white)]"
                            : "border-white/80 group-hover:border-[var(--color-sun)]/60"
                        }`}
                        editButtonClassName="pointer-events-auto size-7 sm:size-8"
                        editMissingAvatarLabel={`Upload avatar for ${child.name}`}
                        fallbackClassName="text-3xl sm:text-4xl"
                        isEditMissingAvatarDisabled={busyAction === "avatar"}
                        name={child.name}
                        onEditMissingAvatar={() => openAvatarPickerForChild(child.id)}
                      />
                      <span className={`max-w-full break-words text-xs font-semibold leading-4 ${isSelected ? "text-[var(--color-ink)]" : "text-[var(--color-ink-soft)]"}`}>
                        {child.name}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ) : null}

        <div className="panel">
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between gap-3">
              <div />

              {!isChildMode ? (
                <div className="flex items-center gap-2">
                  <button
                    className={`whitespace-nowrap px-4 py-2 text-sm ${
                      isChildMode
                        ? "button-primary ring-2 ring-[color:color-mix(in_oklab,var(--color-teal)_24%,white)]"
                        : "button-secondary"
                    }`}
                    onClick={() => {
                      setError(null);
                      if (isChildMode) {
                        setChildModePasscodeOpen(true);
                        return;
                      }

                      setChildModePickerOpen(true);
                    }}
                    type="button"
                  >
                    Child Mode
                  </button>
                  <button
                    className="button-secondary whitespace-nowrap px-4 py-2 text-sm"
                    onClick={() => {
                      setMenuOpen(false);
                      router.push("/watch-stats");
                    }}
                    type="button"
                  >
                    Watch Stats
                  </button>
                  <button
                    aria-label="Create playlist"
                    className="button-primary size-12 shrink-0 justify-center rounded-full p-0 shadow-[0_16px_30px_rgba(255,115,184,0.24)]"
                    onClick={() => {
                      setError(null);
                      setMenuOpen(false);
                      setCreatePlaylistOpen(true);
                    }}
                    title="Create playlist"
                    type="button"
                  >
                    <span aria-hidden="true" className="relative block size-6">
                      <span className="absolute left-1/2 top-1/2 h-1 w-6 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white" />
                      <span className="absolute left-1/2 top-1/2 h-6 w-1 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white" />
                    </span>
                  </button>
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  <button
                    className="button-primary whitespace-nowrap px-4 py-2 text-sm ring-2 ring-[color:color-mix(in_oklab,var(--color-teal)_24%,white)]"
                    onClick={() => {
                      setError(null);
                      setChildModePasscodeOpen(true);
                    }}
                    type="button"
                  >
                    Child Mode
                  </button>
                </div>
              )}
            </div>
          </div>

          <div className="mt-4 grid gap-4 md:grid-cols-2">
            {playlistsLoading ? <PlaylistCardsSkeleton /> : null}

            {!playlistsLoading && playlists.length === 0 ? (
              <div className="rounded-[2rem] border border-dashed border-[var(--color-sun)]/40 bg-white/60 p-6 text-sm text-[color:color-mix(in_oklab,var(--color-ink)_70%,white)]">
                {isChildMode ? "No playlists are ready right now." : <>No playlists yet. Click the <strong>+</strong> button to create your first playlist.</>}
              </div>
            ) : null}

            {!playlistsLoading && playlists.map((playlist) => {
              const isSelected = !isChildMode && isEditorOpen && selectedPlaylist?.id === playlist.id;
              const coverVideo = playlist.videos[0] ?? null;

              return (
                <article
                  className={`rounded-[2rem] border p-5 text-left transition ${
                    isSelected
                      ? "border-[var(--color-teal)] bg-[color:color-mix(in_oklab,var(--color-teal)_12%,white)] shadow-lg"
                      : "border-[color:color-mix(in_oklab,var(--color-sun)_18%,white)] bg-white/78 shadow-[0_14px_32px_rgba(74,41,95,0.08)] hover:-translate-y-0.5 hover:shadow-lg"
                  }`}
                  key={playlist.id}
                >
                  <div className="flex flex-col gap-4">
                    <div className="min-w-0">
                      <button
                        aria-label={`Play ${playlist.name}`}
                        className="mb-4 block w-full overflow-hidden rounded-[1.5rem] border border-white/70 bg-[color:color-mix(in_oklab,var(--color-ink)_6%,white)] text-left transition hover:-translate-y-0.5 hover:shadow-lg"
                        onClick={() => handlePlaylistStartAction(playlist)}
                        type="button"
                      >
                        {coverVideo ? (
                          <div className="relative aspect-video w-full overflow-hidden">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              alt=""
                              className="h-full w-full object-cover"
                              src={coverVideo.thumbnailUrl}
                            />
                            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                              <div className="flex size-16 items-center justify-center rounded-full bg-[rgba(255,255,255,0.4)] text-white shadow-[0_8px_24px_rgba(74,41,95,0.18)] backdrop-blur-[2px]">
                                <Play className="ml-1 size-8 fill-current stroke-[1.75]" />
                              </div>
                            </div>
                          </div>
                        ) : (
                          <div className="relative flex aspect-video w-full items-center justify-center bg-[linear-gradient(135deg,rgba(255,115,184,0.14),rgba(151,234,214,0.18))] text-xs font-semibold uppercase tracking-[0.24em] text-[var(--color-ink-soft)]">
                            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                              <div className="flex size-16 items-center justify-center rounded-full bg-[rgba(255,255,255,0.4)] text-white shadow-[0_8px_24px_rgba(74,41,95,0.18)] backdrop-blur-[2px]">
                                <Play className="ml-1 size-8 fill-current stroke-[1.75]" />
                              </div>
                            </div>
                            <span className="mt-20">Empty playlist</span>
                          </div>
                        )}
                      </button>
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <h3 className="break-words text-2xl font-semibold text-[var(--color-ink)]">
                            {playlist.name}
                          </h3>
                          <p className="mt-2 text-sm text-[color:color-mix(in_oklab,var(--color-ink)_72%,white)]">
                            {playlist.videoCount} videos
                          </p>
                        </div>
                        {!isChildMode ? (
                          <button
                            aria-label={`Edit ${playlist.name}`}
                            className={`inline-flex size-10 shrink-0 items-center justify-center rounded-full border transition ${
                              isSelected
                                ? "border-[var(--color-teal-deep)] bg-[color:color-mix(in_oklab,var(--color-teal)_18%,white)] text-[var(--color-teal-deep)]"
                                : "border-[rgba(217,76,151,0.14)] bg-[rgba(255,251,254,0.92)] text-[var(--color-ink)] hover:bg-[rgba(255,115,184,0.08)]"
                            }`}
                            onClick={(event) => {
                              event.stopPropagation();
                              if (isSelected) {
                                setIsEditorOpen(false);
                                setSelectedPlaylistId(null);
                                setRenameDraft("");
                                return;
                              }

                              setSelectedPlaylistId(playlist.id);
                              setRenameDraft(playlist.name);
                              setIsEditorOpen(true);
                            }}
                            type="button"
                          >
                            <Pencil className="size-4" />
                          </button>
                        ) : null}
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>

        </div>
      </div>

      {!isChildMode && isEditorOpen && selectedPlaylist ? (
        <aside className="grid min-w-0 gap-6">
          <div className="panel min-w-0">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="badge">Playlist editor</p>
            </div>
            <div className="flex w-full gap-2 sm:w-auto">
              <button
                className="button-secondary flex-1 sm:flex-none"
                disabled={selectedIndex <= 0}
                onClick={() => void reorderPlaylistsAction(selectedIndex, selectedIndex - 1)}
                type="button"
              >
                <ArrowUp className="size-4" />
              </button>
              <button
                className="button-secondary flex-1 sm:flex-none"
                disabled={selectedIndex === -1 || selectedIndex >= playlistIds.length - 1}
                onClick={() => void reorderPlaylistsAction(selectedIndex, selectedIndex + 1)}
                type="button"
              >
                <ArrowDown className="size-4" />
              </button>
            </div>
          </div>

            <>
              <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
                <input
                  className="field min-w-0 flex-1"
                  value={renameValue}
                  onChange={(event) => setRenameDraft(event.target.value)}
                />
                <div className="grid w-full grid-cols-2 gap-3 sm:hidden">
                  <button
                    className="button-secondary w-full"
                    disabled={isBusy || renameValue.trim().length === 0}
                    onClick={() => void renameSelectedPlaylistAction()}
                    type="button"
                  >
                    Rename
                  </button>
                  <button
                    className="button-secondary w-full text-red-700"
                    onClick={() => setDeletePlaylistOpen(true)}
                    type="button"
                  >
                    <Trash2 className="size-4" />
                    Delete
                  </button>
                </div>
                <div className="hidden sm:flex sm:flex-wrap sm:items-center sm:gap-3">
                  <button
                    className="button-secondary"
                    disabled={isBusy || renameValue.trim().length === 0}
                    onClick={() => void renameSelectedPlaylistAction()}
                    type="button"
                  >
                    Rename
                  </button>
                  <button
                    className="button-secondary text-red-700"
                    onClick={() => setDeletePlaylistOpen(true)}
                    type="button"
                  >
                    <Trash2 className="size-4" />
                    Delete
                  </button>
                </div>
              </div>

              <div className="mt-6 rounded-[2rem] border border-white/70 bg-white/70 p-5">
                <p className="text-xs uppercase tracking-[0.25em] text-[var(--color-sun-deep)]">Manual video add</p>

                <div className="mt-4 flex flex-col gap-3 sm:flex-row">
                  <input
                    className="field flex-1"
                    onKeyDown={(event) => {
                      if (event.key === "Enter" && !isBusy && manualVideoSource.trim().length >= 3) {
                        event.preventDefault();
                        void addManualVideoAction();
                      }
                    }}
                    placeholder="https://www.youtube.com/watch?v=..."
                    value={manualVideoSource}
                    onChange={(event) => setManualVideoSource(event.target.value)}
                  />
                  <button
                    className="button-primary"
                    disabled={isBusy || manualVideoSource.trim().length < 3}
                    onClick={() => void addManualVideoAction()}
                    type="button"
                  >
                    <Plus className="size-4" />
                    Add video
                  </button>
                </div>
              </div>

              <div className="mt-6 rounded-[2rem] border border-white/70 bg-white/70 p-5">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="text-xs uppercase tracking-[0.25em] text-[var(--color-sun-deep)]">Video search</p>
                  </div>
                </div>

                <div className="mt-5 flex flex-col gap-3 sm:flex-row">
                  <input
                    className="field flex-1"
                    onKeyDown={(event) => {
                      if (event.key === "Enter" && !isBusy && selectedPlaylist && aiQuery.trim().length >= 2) {
                        event.preventDefault();
                        void searchWithAiAction();
                      }
                    }}
                    placeholder="Try: calm dinosaur science videos for preschool"
                    value={aiQuery}
                    onChange={(event) => setAiQuery(event.target.value)}
                  />
                  <button
                    className="button-primary"
                    disabled={!selectedPlaylist || aiQuery.trim().length < 2 || isBusy}
                    onClick={() => void searchWithAiAction()}
                    type="button"
                  >
                    {busyAction === "ai-search" ? <LoaderCircle className="size-4 animate-spin" /> : <Search className="size-4" />}
                    {busyAction === "ai-search" ? "Searching..." : "Search"}
                  </button>
                </div>

                {aiResults.length > 0 ? (
                  <div className="mt-5 flex gap-3">
                    <button
                      className="button-primary flex-1 sm:flex-none"
                      disabled={!selectedPlaylist || selectedAiIds.length === 0 || isBusy}
                      onClick={() => void addSelectedVideosAction()}
                      type="button"
                    >
                      <Plus className="size-4" />
                      Add videos
                    </button>
                    <button
                      className="button-secondary flex-1 sm:flex-none"
                      disabled={aiResults.length === 0 || isBusy}
                      onClick={() => setSelectedAiIds(aiResults.map((candidate) => candidate.youtubeVideoId))}
                      type="button"
                    >
                      Select all
                    </button>
                    <button
                      className="button-secondary flex-1 sm:flex-none"
                      disabled={selectedAiIds.length === 0 || isBusy}
                      onClick={() => setSelectedAiIds([])}
                      type="button"
                    >
                      Deselect all
                    </button>
                    <button
                      className="button-secondary flex-1 sm:flex-none"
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

                <div className="mt-5 grid gap-3">
                  {aiResults.map((candidate, index) => {
                    const checked = selectedAiIds.includes(candidate.youtubeVideoId);
                    return (
                      <article
                        className={`block cursor-pointer overflow-hidden rounded-[2rem] border p-4 transition hover:border-[var(--color-teal)] hover:ring-2 hover:ring-[color:color-mix(in_oklab,var(--color-teal)_24%,white)] sm:p-5 lg:rounded-[1.75rem] ${
                          checked ? "border-[var(--color-teal)] bg-[color:color-mix(in_oklab,var(--color-teal)_12%,white)] ring-2 ring-[color:color-mix(in_oklab,var(--color-teal)_24%,white)]" : "border-white/70 bg-white/70"
                        }`}
                        key={candidate.youtubeVideoId}
                        onClick={() => toggleAiSelection(candidate.youtubeVideoId)}
                      >
                        <div className="lg:grid lg:grid-cols-[auto_minmax(0,1fr)] lg:items-start lg:gap-4">
                          <button
                            aria-label={`Preview ${candidate.title}`}
                            className="group block w-full cursor-pointer overflow-hidden rounded-[1.6rem] bg-[color:color-mix(in_oklab,var(--color-ink)_6%,white)] lg:w-auto lg:rounded-2xl"
                            onClick={(event) => {
                              event.stopPropagation();
                              setLightboxVideo({
                                youtubeVideoId: candidate.youtubeVideoId,
                                title: candidate.title
                              });
                            }}
                            type="button"
                          >
                            <div className="aspect-video w-full overflow-hidden bg-[var(--color-ink)]/8 lg:h-20 lg:w-32 lg:aspect-auto">
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                alt=""
                                className="h-full w-full object-cover transition duration-200 group-hover:scale-[1.01]"
                                src={candidate.thumbnailUrl}
                              />
                            </div>
                          </button>

                          <div className="mt-4 min-w-0 sm:mt-5 lg:mt-0 lg:grid lg:grid-cols-[minmax(0,1fr)_auto] lg:gap-x-3">
                            <div className="flex min-w-0 items-start justify-between gap-3">
                              <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-[var(--color-ink-soft)]">
                                <span className="text-[var(--color-sun-deep)]">Video {index + 1}</span>
                                <span>{formatDuration(candidate.durationSeconds)}</span>
                              </div>
                              <div className="ml-auto flex shrink-0 items-start justify-end">
                                <input
                                  checked={checked}
                                  className="size-5 shrink-0 accent-[var(--color-teal-deep)]"
                                  onChange={() => toggleAiSelection(candidate.youtubeVideoId)}
                                  onClick={(event) => event.stopPropagation()}
                                  type="checkbox"
                                />
                              </div>
                            </div>

                          <div className="mt-2 min-w-0 lg:mt-1 lg:col-start-1">
                              <h3 className="break-words text-xl font-semibold text-[var(--color-ink)] lg:text-lg">{candidate.title}</h3>
                              {channelLinks[candidate.youtubeVideoId] ? (
                                <a
                                  className="mt-2 inline-block max-w-full break-words text-sm font-medium text-[var(--color-teal-deep)] underline decoration-[color:color-mix(in_oklab,var(--color-teal-deep)_62%,white)] underline-offset-2 transition hover:text-[color:color-mix(in_oklab,var(--color-teal-deep)_84%,black)] hover:decoration-[var(--color-teal-deep)] lg:mt-1"
                                  href={channelLinks[candidate.youtubeVideoId]}
                                  onClick={(event) => event.stopPropagation()}
                                  rel="noreferrer"
                                  target="_blank"
                                >
                                  {candidate.channelTitle}
                                </a>
                              ) : (
                                <p className="mt-2 break-words text-sm text-[color:color-mix(in_oklab,var(--color-ink)_70%,white)] lg:mt-1">
                                  {candidate.channelTitle}
                                </p>
                              )}
                            </div>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>

                {error ? <div className="mt-5 rounded-3xl border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div> : null}
              </div>

              <div className="mt-8 flex items-center gap-4">
                <div className="h-px flex-1 bg-[color:color-mix(in_oklab,var(--color-ink)_12%,white)]" />
                <span className="text-xs font-semibold uppercase tracking-[0.28em] text-[var(--color-ink-soft)]">
                  Current playlist videos ({selectedPlaylist.videos.length})
                </span>
                <div className="h-px flex-1 bg-[color:color-mix(in_oklab,var(--color-ink)_12%,white)]" />
              </div>

              <div className="mt-6 grid gap-3">
                {selectedPlaylist.videos.length === 0 ? (
                  <div className="rounded-[2rem] border border-dashed border-[var(--color-teal)]/30 bg-white/60 p-5 text-sm text-[color:color-mix(in_oklab,var(--color-ink)_72%,white)]">
                    No approved videos yet. Paste a YouTube link above or use video search to build the playlist.
                  </div>
                ) : null}

                {selectedPlaylist.videos.map((video, index) => (
                  (() => {
                    const isDeletingVideo = busyAction === `delete-video-${video.id}`;

                    return (
                  <article
                    className={`cursor-grab overflow-hidden rounded-[2rem] border bg-white/70 p-4 transition active:cursor-grabbing hover:border-[var(--color-teal)] hover:ring-2 hover:ring-[color:color-mix(in_oklab,var(--color-teal)_24%,white)] sm:p-5 lg:rounded-[1.75rem] ${
                      dropTargetVideoIndex === index
                        ? "border-[var(--color-teal-deep)] ring-2 ring-[color:color-mix(in_oklab,var(--color-teal)_35%,white)]"
                        : "border-white/70"
                    }`}
                    draggable
                    key={video.id}
                    onDragOver={(event) => {
                      event.preventDefault();
                      if (draggedVideoIndex !== null && draggedVideoIndex !== index) {
                        setDropTargetVideoIndex(index);
                      }
                    }}
                    onDrop={(event) => {
                      event.preventDefault();
                      if (draggedVideoIndex !== null && draggedVideoIndex !== index) {
                        void reorderPlaylistVideosAction(draggedVideoIndex, index);
                      }
                      setDraggedVideoIndex(null);
                      setDropTargetVideoIndex(null);
                    }}
                    onDragEnd={() => {
                      setDraggedVideoIndex(null);
                      setDropTargetVideoIndex(null);
                    }}
                    onDragStart={() => {
                      setDraggedVideoIndex(index);
                      setDropTargetVideoIndex(index);
                    }}
                  >
                    <div className="lg:grid lg:grid-cols-[auto_minmax(0,1fr)] lg:items-start lg:gap-4">
                      <button
                        aria-label={`Preview ${video.title}`}
                        className="group block w-full cursor-pointer overflow-hidden rounded-[1.6rem] bg-[color:color-mix(in_oklab,var(--color-ink)_6%,white)] lg:w-auto lg:rounded-2xl"
                        onClick={() => setLightboxVideo(video)}
                        type="button"
                      >
                        <div className="aspect-video w-full overflow-hidden bg-[var(--color-ink)]/8 lg:h-20 lg:w-32 lg:aspect-auto">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            alt=""
                            className="h-full w-full object-cover transition duration-200 group-hover:scale-[1.01]"
                            src={video.thumbnailUrl}
                          />
                        </div>
                      </button>

                      <div className="mt-4 min-w-0 sm:mt-5 lg:mt-0 lg:grid lg:grid-cols-[minmax(0,1fr)_auto] lg:gap-x-3">
                        <div className="flex min-w-0 flex-wrap items-center justify-between gap-3 lg:justify-start">
                          <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-[var(--color-ink-soft)]">
                            <span className="text-[var(--color-sun-deep)]">Video {index + 1}</span>
                            <span>{formatDuration(video.durationSeconds)}</span>
                          </div>
                          <button
                            aria-label={`Remove ${video.title}`}
                            className="inline-flex size-9 items-center justify-center rounded-full border border-red-200 bg-white/70 text-red-700 transition hover:bg-red-50 cursor-pointer lg:hidden"
                            disabled={isBusy}
                            onClick={() => void deletePlaylistVideoAction(video.id)}
                            type="button"
                          >
                            {isDeletingVideo ? <LoaderCircle className="size-4 animate-spin" /> : <Trash2 className="size-4" />}
                          </button>
                        </div>

                        <div className="hidden lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:flex lg:items-start lg:justify-end">
                          <button
                            aria-label={`Remove ${video.title}`}
                            className="inline-flex size-9 items-center justify-center rounded-full border border-red-200 bg-white/70 text-red-700 transition hover:bg-red-50 cursor-pointer"
                            disabled={isBusy}
                            onClick={() => void deletePlaylistVideoAction(video.id)}
                            type="button"
                          >
                            {isDeletingVideo ? <LoaderCircle className="size-4 animate-spin" /> : <Trash2 className="size-4" />}
                          </button>
                        </div>

                        <div className="mt-2 min-w-0 lg:mt-1 lg:col-start-1">
                          <h3 className="break-words text-xl font-semibold text-[var(--color-ink)] lg:text-lg">{video.title}</h3>
                          {channelLinks[video.youtubeVideoId] ? (
                            <a
                              className="mt-2 inline-block max-w-full break-words text-sm font-medium text-[var(--color-teal-deep)] underline decoration-[color:color-mix(in_oklab,var(--color-teal-deep)_62%,white)] underline-offset-2 transition hover:text-[color:color-mix(in_oklab,var(--color-teal-deep)_84%,black)] hover:decoration-[var(--color-teal-deep)] lg:mt-1"
                              href={channelLinks[video.youtubeVideoId]}
                              rel="noreferrer"
                              target="_blank"
                            >
                              {video.channelTitle}
                            </a>
                          ) : (
                            <p className="mt-2 break-words text-sm text-[color:color-mix(in_oklab,var(--color-ink)_70%,white)] lg:mt-1">{video.channelTitle}</p>
                          )}
                        </div>
                      </div>
                    </div>
                  </article>
                    );
                  })()
                ))}
              </div>
            </>
          </div>
        </aside>
      ) : null}

      {avatarSourceFile && avatarTargetChildId ? (
        <ChildAvatarCropDialog
          file={avatarSourceFile}
          isSaving={busyAction === "avatar"}
          key={`${avatarTargetChildId}-${avatarSourceFile.name}-${avatarSourceFile.lastModified}`}
          onCancel={() => {
            if (busyAction !== "avatar") {
              setAvatarSourceFile(null);
              setAvatarTargetChildId(null);
            }
          }}
          onSave={saveAvatar}
        />
      ) : null}
    </section>
  );
}
