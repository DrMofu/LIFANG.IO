"use client";

import { useCallback, useLayoutEffect, useRef, useState } from "react";
import { useInspectionAudio } from "@/components/practice/use-inspection-audio";

const START_SECONDS = 3;

export function useTrainerCountdown(active: boolean) {
  const [countdown, setCountdown] = useState(START_SECONDS);
  const phase = useRef("idle");
  const { playInspectionBeep, cancelInspectionAudio } = useInspectionAudio(phase, "countdown");
  const pending = useRef<{ timer: number; resolve(start: boolean): void } | null>(null);

  const cancelCountdown = useCallback(() => {
    const current = pending.current;
    if (!current) return;
    pending.current = null;
    phase.current = "idle";
    window.clearTimeout(current.timer);
    cancelInspectionAudio();
    current.resolve(false);
  }, [cancelInspectionAudio]);

  useLayoutEffect(() => {
    if (!active) cancelCountdown();
    return () => { if (active) cancelCountdown(); };
  }, [active, cancelCountdown]);

  const startCountdown = useCallback(() => {
    cancelCountdown();
    phase.current = "countdown";
    return new Promise<boolean>(resolve => {
      function tick(remaining: number) {
        if (remaining === 0) {
          pending.current = null;
          playInspectionBeep("bright");
          phase.current = "idle";
          resolve(true);
          return;
        }
        setCountdown(remaining);
        playInspectionBeep("soft");
        pending.current = { timer: window.setTimeout(() => tick(remaining - 1), 1000), resolve };
      }
      // Play the first cue in the click / key event so mobile browsers can unlock audio.
      tick(START_SECONDS);
    });
  }, [cancelCountdown, playInspectionBeep]);

  return { countdown, startCountdown };
}
