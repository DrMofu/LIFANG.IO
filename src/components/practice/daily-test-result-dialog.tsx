"use client";

import { Download, RotateCcw, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useCubeAppearance } from "@/components/cube/cube-appearance-provider";
import { useLanguage } from "@/components/i18n/language-provider";
import { mountSmartCube, type SmartCubeApi } from "@/lib/cube/smart-cube";
import type { DailyLevelEntry } from "@/lib/records/solve-history";
import { useNightMode } from "@/lib/settings/theme";
import { fmtShort } from "@/lib/utils/format";
import { drawDailyTestPoster, loadPosterAssets } from "./daily-test-poster";

type DailyTestResultDialogProps = {
  entry: DailyLevelEntry;
  onRetry?: () => void;
  onClose: () => void;
};

export function DailyTestResultDialog({ entry, onRetry, onClose }: DailyTestResultDialogProps) {
  const { t, locale } = useLanguage();
  const nightMode = useNightMode();
  const { orientation, faceColors, cubeStyle } = useCubeAppearance();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const cubeRef = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const title = t("每日测试");
  const summary = [
    entry.localDate, `${t("dailyResult.average")}${locale === "zh" ? " Ao5" : ""} ${fmtShort(entry.averageMs)}`,
    t("dailyResult.details"), ...entry.solves.map(({ ms }) => fmtShort(ms)),
  ].join(" · ");

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const previousFocus = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    dialog.showModal();
    // Focus the result itself so reopening after Escape doesn't select an action.
    dialog.focus({ preventScroll: true });
    document.body.style.overflow = "hidden";
    return () => {
      dialog.close();
      document.body.style.overflow = previousOverflow;
      if (previousFocus instanceof HTMLElement && previousFocus.isConnected) {
        previousFocus.focus({ preventScroll: true });
      }
    };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = cubeRef.current;
    if (!canvas || !container) return;
    let cancelled = false;
    let api: SmartCubeApi | null = null;
    function release() {
      api?.dispose();
      api = null;
    }

    void loadPosterAssets().then((logo) => {
      if (cancelled) return;
      api = mountSmartCube(container, {
        orientation, faceColors, cubeStyle,
        interactionLocked: true,
        wheelZoomEnabled: false,
        pinchZoomEnabled: false,
        maxFps: null,
        defaultDisplayState: { cameraDistance: 5.7, cameraLatitude: 32, cameraLongitude: 44 },
        onFirstRender(frame) {
          // Copy the WebGL frame before the browser clears its drawing buffer.
          try {
            drawDailyTestPoster(canvas, entry, title, nightMode, logo, frame);
            setStatus("ready");
          } catch {
            setStatus("error");
          } finally {
            queueMicrotask(release);
          }
        },
      });
      if (!api && !cancelled) setStatus("error");
    }).catch(() => {
      if (!cancelled) setStatus("error");
    });
    return () => {
      cancelled = true;
      release();
    };
  }, [entry, title, nightMode, orientation, faceColors, cubeStyle]);

  function saveImage() {
    const canvas = canvasRef.current;
    if (!canvas || status !== "ready") return;
    const link = document.createElement("a");
    link.download = `LiFang-daily-${entry.localDate}.png`;
    link.href = canvas.toDataURL("image/png");
    link.click();
  }

  return (
    <dialog
      ref={dialogRef}
      className="daily-result-dialog daily-poster-dialog ui-info-panel"
      aria-label={t("dailyResult.title")}
      onCancel={onClose}
      onClick={(event) => {
        if (event.target !== event.currentTarget) return;
        const bounds = event.currentTarget.getBoundingClientRect();
        if (
          event.clientX < bounds.left || event.clientX > bounds.right ||
          event.clientY < bounds.top || event.clientY > bounds.bottom
        ) onClose();
      }}
    >
      <div ref={cubeRef} className="daily-poster-cube" aria-hidden="true" />
      <canvas ref={canvasRef} width={1080} height={1440} role="img" aria-label={summary} hidden={status !== "ready"} />
      {status !== "ready" && (
        <div className="daily-poster-fallback" aria-busy={status === "loading"}>
          <span>{title} · Ao5</span>
          <strong>{fmtShort(entry.averageMs)}</strong>
          {status === "error" && (
            <>
              <span>{entry.solves.map(({ ms }) => fmtShort(ms)).join(" · ")}</span>
              <span role="alert">{t("dailyResult.unavailable")}</span>
            </>
          )}
        </div>
      )}
      <div className="daily-result-actions">
        <button type="button" disabled={!onRetry} onClick={onRetry}>
          <RotateCcw size={18} aria-hidden="true" />{t("dailyResult.retry")}
        </button>
        <button type="button" disabled={status !== "ready"} onClick={saveImage}>
          <Download size={18} aria-hidden="true" />{t("dailyResult.save")}
        </button>
        <button type="button" onClick={onClose}>
          <X size={18} aria-hidden="true" />{t("关闭")}
        </button>
      </div>
    </dialog>
  );
}
