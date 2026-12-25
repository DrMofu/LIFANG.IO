"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { useCubeAppearance } from "@/components/cube/cube-appearance-provider";
import type { CubeOrientation } from "@/lib/cube/cube-appearance";
import { useNightMode } from "@/lib/settings/theme";
import { CUBE_CAMERA_PRESETS } from "@/lib/cube/cube-camera-presets";
import { mountSmartCube, type CubeFace, type HintArrowStyle, type SmartCubeApi } from "@/lib/cube/smart-cube";

type TutorialStaticCubeProps = {
  faceColors: Record<CubeFace, string>;
  orientation: CubeOrientation;
  formulaFacelets?: string;
  hintMove?: string;
  hintArrowStyle?: HintArrowStyle;
  transparentFormulaFacelets?: boolean;
  cameraDistance?: number;
  cameraLatitude?: number;
  cameraLongitude?: number;
  className?: string;
  sizes?: string;
  highlight?: number[];
};

const FACE_ORDER: CubeFace[] = ["U", "R", "F", "D", "L", "B"];
const SNAPSHOT_CACHE_LIMIT = 160;
const SNAPSHOT_PRELOAD_MARGIN_PX = 600;
type CubeSnapshot = { src: string; outlines: string[] };
const snapshotCache = new Map<string, CubeSnapshot>();
let snapshotQueue: Promise<void> = Promise.resolve();

function enqueueSnapshot(job: () => Promise<void>) {
  const pending = snapshotQueue.then(job, job);
  snapshotQueue = pending.catch(() => undefined);
  return pending;
}

function cacheSnapshot(key: string, snapshot: CubeSnapshot) {
  snapshotCache.set(key, snapshot);
  if (snapshotCache.size <= SNAPSHOT_CACHE_LIMIT) return;
  const oldestKey = snapshotCache.keys().next().value;
  if (oldestKey) snapshotCache.delete(oldestKey);
}

function snapshotKey({
  faceColors,
  orientation,
  formulaFacelets,
  hintMove,
  hintArrowStyle,
  transparentFormulaFacelets,
  cameraDistance,
  cameraLatitude,
  cameraLongitude,
}: TutorialStaticCubeProps) {
  const colors = FACE_ORDER.map((face) => faceColors[face]).join("|");
  return [
    hintMove ?? "",
    hintArrowStyle ?? "standard",
    formulaFacelets ?? "",
    transparentFormulaFacelets ? "transparent" : "solid",
    String(cameraDistance ?? CUBE_CAMERA_PRESETS.formulas.displayState.cameraDistance),
    String(cameraLatitude ?? CUBE_CAMERA_PRESETS.formulas.displayState.cameraLatitude),
    String(cameraLongitude ?? CUBE_CAMERA_PRESETS.formulas.displayState.cameraLongitude),
    orientation.top,
    orientation.front,
    colors,
  ].join("|");
}

export function TutorialStaticCube(props: TutorialStaticCubeProps) {
  const {
    faceColors,
    orientation,
    formulaFacelets,
    hintMove,
    hintArrowStyle,
    transparentFormulaFacelets = false,
    cameraDistance = CUBE_CAMERA_PRESETS.formulas.displayState.cameraDistance,
    cameraLatitude = CUBE_CAMERA_PRESETS.formulas.displayState.cameraLatitude,
    cameraLongitude = CUBE_CAMERA_PRESETS.formulas.displayState.cameraLongitude,
    className,
    sizes = "240px",
    highlight,
  } = props;
  const mountRef = useRef<HTMLDivElement | null>(null);
  const { cubeStyle } = useCubeAppearance();
  const nightMode = useNightMode();
  // The same pose appears in both small overview thumbnails and larger annotated diagrams.
  const key = `${highlight?.join(",") ?? ""}|${sizes}|${cubeStyle}|${hintMove && nightMode ? "night" : "default"}|${snapshotKey(props)}`;
  const [renderedSnapshot, setRenderedSnapshot] = useState<{ key: string; snapshot: CubeSnapshot } | null>(null);
  const snapshot = renderedSnapshot?.key === key
    ? renderedSnapshot.snapshot
    : snapshotCache.get(key) ?? null;

  useEffect(() => {
    if (snapshotCache.has(key)) return;

    let cancelled = false;
    let queued = false;
    let observer: IntersectionObserver | null = null;
    let api: SmartCubeApi | null = null;
    let finishJob: (() => void) | null = null;

    function releaseRenderer() {
      const mountedApi = api;
      api = null;
      mountedApi?.dispose();
      finishJob?.();
      finishJob = null;
    }

    function startSnapshot() {
      if (cancelled || queued) return;
      queued = true;
      void enqueueSnapshot(async () => {
        const container = mountRef.current;
        if (cancelled || !container?.isConnected) return;
        const queuedSnapshot = snapshotCache.get(key);
        if (queuedSnapshot) {
          setRenderedSnapshot({ key, snapshot: queuedSnapshot });
          return;
        }

        await new Promise<void>((resolve) => {
          finishJob = resolve;
          try {
            api = mountSmartCube(container, {
              cubeStyle,
              faceColors,
              orientation,
              interactionLocked: true,
              wheelZoomEnabled: false,
              animateHintArrow: false,
              hintArrowStyle,
              initialHintMove: hintMove,
              initialFormulaFacelets: formulaFacelets,
              transparentFormulaFacelets,
              maxFps: null,
              defaultDisplayState: {
                ...CUBE_CAMERA_PRESETS.formulas.displayState,
                cameraDistance,
                cameraLatitude,
                cameraLongitude,
              },
              onFirstRender(canvas, projectSticker) {
                const outlines = (highlight ?? []).flatMap(index => {
                  const points = projectSticker(index);
                  return points ? [points.map(([x, y]) => `${x * 100},${y * 100}`).join(" ")] : [];
                });
                const snapshot = { src: canvas.toDataURL("image/png"), outlines };
                cacheSnapshot(key, snapshot);
                if (!cancelled) setRenderedSnapshot({ key, snapshot });
                queueMicrotask(releaseRenderer);
              },
            });
            if (!api) releaseRenderer();
          } catch {
            releaseRenderer();
          }
        });
      });
    }

    const target = mountRef.current?.parentElement;
    if (!target || typeof IntersectionObserver === "undefined") {
      startSnapshot();
    } else {
      observer = new IntersectionObserver((entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        observer?.disconnect();
        startSnapshot();
      }, { rootMargin: `${SNAPSHOT_PRELOAD_MARGIN_PX}px 0px` });
      observer.observe(target);
    }

    return () => {
      cancelled = true;
      observer?.disconnect();
      releaseRenderer();
    };
  }, [
    cubeStyle,
    faceColors,
    cameraDistance,
    cameraLatitude,
    cameraLongitude,
    formulaFacelets,
    hintMove,
    hintArrowStyle,
    highlight,
    key,
    orientation,
    transparentFormulaFacelets,
  ]);

  return (
    <div className={`tutorial-static-cube${className ? ` ${className}` : ""}`} aria-hidden="true">
      <div className={`tutorial-static-cube-mount${snapshot ? " is-hidden" : ""}`} ref={mountRef} />
      {snapshot ? (
        <Image
          className="tutorial-static-cube-snapshot"
          src={snapshot.src}
          alt=""
          fill
          sizes={sizes}
          unoptimized
          draggable={false}
        />
      ) : null}
      {snapshot && snapshot.outlines.length > 0 && (
        <svg viewBox="0 0 100 100" aria-hidden="true">
          {snapshot.outlines.map(points => <polygon key={points} points={points} vectorEffect="non-scaling-stroke" />)}
        </svg>
      )}
    </div>
  );
}
