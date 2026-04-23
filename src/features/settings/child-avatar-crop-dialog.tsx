"use client";

import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { LoaderCircle, ZoomIn } from "lucide-react";

import { CHILD_AVATAR_OUTPUT_MIME_TYPE, CHILD_AVATAR_OUTPUT_SIZE } from "@/lib/child-avatar";

const PREVIEW_SIZE = 256;
const MIN_ZOOM = 1;
const MAX_ZOOM = 3;
const ZOOM_STEP = 0.01;

type ChildAvatarCropDialogProps = {
  childName: string;
  file: File;
  isSaving: boolean;
  onCancel: () => void;
  onSave: (avatar: Blob) => Promise<void> | void;
};

type Offset = {
  x: number;
  y: number;
};

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max);
}

function getViewportMetrics(width: number, height: number, zoom: number) {
  if (!width || !height) {
    return {
      baseScale: 1,
      maxOffsetX: 0,
      maxOffsetY: 0,
      scaledHeight: PREVIEW_SIZE,
      scaledWidth: PREVIEW_SIZE
    };
  }

  const baseScale = Math.max(PREVIEW_SIZE / width, PREVIEW_SIZE / height);
  const scaledWidth = width * baseScale * zoom;
  const scaledHeight = height * baseScale * zoom;

  return {
    baseScale,
    maxOffsetX: Math.max(0, (scaledWidth - PREVIEW_SIZE) / 2),
    maxOffsetY: Math.max(0, (scaledHeight - PREVIEW_SIZE) / 2),
    scaledHeight,
    scaledWidth
  };
}

export function ChildAvatarCropDialog({ childName, file, isSaving, onCancel, onSave }: ChildAvatarCropDialogProps) {
  const imageRef = useRef<HTMLImageElement | null>(null);
  const dragStateRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    startOffset: Offset;
  } | null>(null);
  const objectUrl = useMemo(() => URL.createObjectURL(file), [file]);
  const [isImageReady, setIsImageReady] = useState(false);
  const [naturalSize, setNaturalSize] = useState({ width: 0, height: 0 });
  const [zoom, setZoom] = useState(MIN_ZOOM);
  const [offset, setOffset] = useState<Offset>({ x: 0, y: 0 });
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      URL.revokeObjectURL(objectUrl);
    };
  }, [objectUrl]);

  const viewport = useMemo(() => getViewportMetrics(naturalSize.width, naturalSize.height, zoom), [naturalSize.height, naturalSize.width, zoom]);

  function handleImageLoad() {
    if (!imageRef.current) {
      return;
    }

    setNaturalSize({
      height: imageRef.current.naturalHeight,
      width: imageRef.current.naturalWidth
    });
    setOffset({ x: 0, y: 0 });
    setIsImageReady(true);
  }

  function handleZoomChange(nextZoomValue: number) {
    const nextViewport = getViewportMetrics(naturalSize.width, naturalSize.height, nextZoomValue);
    setZoom(nextZoomValue);
    setOffset((current) => ({
      x: clamp(current.x, -nextViewport.maxOffsetX, nextViewport.maxOffsetX),
      y: clamp(current.y, -nextViewport.maxOffsetY, nextViewport.maxOffsetY)
    }));
  }

  function handlePointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (!isImageReady) {
      return;
    }

    dragStateRef.current = {
      pointerId: event.pointerId,
      startOffset: offset,
      startX: event.clientX,
      startY: event.clientY
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function handlePointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    const dragState = dragStateRef.current;
    if (!dragState || dragState.pointerId !== event.pointerId) {
      return;
    }

    setOffset({
      x: clamp(dragState.startOffset.x + (event.clientX - dragState.startX), -viewport.maxOffsetX, viewport.maxOffsetX),
      y: clamp(dragState.startOffset.y + (event.clientY - dragState.startY), -viewport.maxOffsetY, viewport.maxOffsetY)
    });
  }

  function handlePointerUp(event: ReactPointerEvent<HTMLDivElement>) {
    if (dragStateRef.current?.pointerId !== event.pointerId) {
      return;
    }

    dragStateRef.current = null;

    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  }

  async function handleSave() {
    if (!imageRef.current || !isImageReady || isSaving) {
      return;
    }

    try {
      const canvas = document.createElement("canvas");
      canvas.width = CHILD_AVATAR_OUTPUT_SIZE;
      canvas.height = CHILD_AVATAR_OUTPUT_SIZE;
      const context = canvas.getContext("2d");

      if (!context) {
        throw new Error("Unable to crop this image.");
      }

      const scale = viewport.baseScale * zoom;
      const left = (PREVIEW_SIZE - viewport.scaledWidth) / 2 + offset.x;
      const top = (PREVIEW_SIZE - viewport.scaledHeight) / 2 + offset.y;
      const sourceX = Math.max(0, (0 - left) / scale);
      const sourceY = Math.max(0, (0 - top) / scale);
      const sourceSize = PREVIEW_SIZE / scale;

      context.drawImage(imageRef.current, sourceX, sourceY, sourceSize, sourceSize, 0, 0, CHILD_AVATAR_OUTPUT_SIZE, CHILD_AVATAR_OUTPUT_SIZE);

      const blob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob(
          (nextBlob) => {
            if (nextBlob) {
              resolve(nextBlob);
              return;
            }

            reject(new Error("Unable to crop this image."));
          },
          CHILD_AVATAR_OUTPUT_MIME_TYPE,
          0.9
        );
      });

      setError(null);
      await onSave(blob);
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Unable to crop this image.");
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[color:color-mix(in_oklab,var(--color-ink)_65%,black)]/60 p-5 backdrop-blur-sm"
      onClick={onCancel}
    >
      <div className="panel w-full max-w-2xl" onClick={(event) => event.stopPropagation()}>
        <h2 className="font-display text-4xl text-[var(--color-ink)]">Crop {childName}&apos;s avatar</h2>
        <p className="mt-3 text-sm text-[color:color-mix(in_oklab,var(--color-ink)_72%,white)]">
          Drag to reposition the photo, then use zoom until it looks right.
        </p>

        <div className="mt-6 flex justify-center">
          <div
            className="relative h-64 w-64 touch-none overflow-hidden rounded-[2rem] bg-[color:color-mix(in_oklab,var(--color-ink)_8%,white)]"
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            style={{ touchAction: "none" }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              alt=""
              className="pointer-events-none absolute left-1/2 top-1/2 max-w-none select-none"
              draggable={false}
              onLoad={handleImageLoad}
              ref={imageRef}
              src={objectUrl}
              style={{
                height: viewport.scaledHeight,
                transform: `translate(calc(-50% + ${offset.x}px), calc(-50% + ${offset.y}px))`,
                width: viewport.scaledWidth
              }}
            />

            {!isImageReady ? (
              <div className="absolute inset-0 grid place-items-center text-[var(--color-ink-soft)]">
                <LoaderCircle className="size-7 animate-spin" />
              </div>
            ) : null}

            <div className="pointer-events-none absolute inset-4 rounded-full border-2 border-white/90 shadow-[0_0_0_999px_rgba(27,24,41,0.42)]" />
          </div>
        </div>

        <label className="mt-6 grid gap-2">
          <span className="inline-flex items-center gap-2 text-sm font-medium text-[var(--color-ink)]">
            <ZoomIn className="size-4" />
            Zoom
          </span>
          <input
            className="w-full accent-[var(--color-teal-deep)]"
            max={MAX_ZOOM}
            min={MIN_ZOOM}
            onChange={(event) => handleZoomChange(Number(event.target.value))}
            step={ZOOM_STEP}
            type="range"
            value={zoom}
          />
        </label>

        {error ? <div className="mt-4 rounded-3xl border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div> : null}

        <div className="mt-6 flex flex-wrap gap-3">
          <button className="button-secondary" disabled={isSaving} onClick={onCancel} type="button">
            Cancel
          </button>
          <button className="button-primary" disabled={!isImageReady || isSaving} onClick={() => void handleSave()} type="button">
            {isSaving ? <LoaderCircle className="size-4 animate-spin" /> : null}
            Save avatar
          </button>
        </div>
      </div>
    </div>
  );
}
