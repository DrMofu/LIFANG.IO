import { isCubeSerialAfter, normalizeCubeSerial } from "@/lib/connection/cube-serial";
import { invertMoveNotation } from "@/lib/cube/algorithms";
import { faceletsToPattern } from "@/lib/cube/facelets-pattern";
import { ScrambleGuide, nextScrambleMove, type ScrambleProgress } from "@/lib/training/scramble-guide";

type ScrambleEvents = {
  update(progress: ScrambleProgress): void;
  requestConfirmation?(): void;
  finish(progress: ScrambleProgress): void;
  syncError(): void;
};

// Keep Bluetooth turns synchronous once the puzzle has loaded. A slow solve must
// never delay the last scramble turn or consume the first timed move.
export function startScrambleSession(
  moves: string[], startFacelets: string | null, events: ScrambleEvents, origin: "current" | "solved" = "current",
) {
  let guide: ScrambleGuide | undefined;
  let serial: number | undefined;
  let pending: string[] = [];
  let loading = false;
  let revision = 0;
  let stopped = false;
  let retrySync = false;
  let timer: ReturnType<typeof setTimeout> | undefined;

  function stop() {
    clearTimeout(timer);
    stopped = true;
  }

  function publish(active: ScrambleGuide, confirmed = false) {
    clearTimeout(timer);
    if (active.finished) {
      // Smart Solve stays live until the device confirms the solved state.
      // A differing snapshot or another turn can still change the formula.
      if (events.requestConfirmation && !confirmed) {
        events.update({ ...active.progress, status: "confirming" });
        events.requestConfirmation();
        return;
      }
      stop();
      events.finish(active.progress);
      return;
    }
    events.update(active.progress);
    if (!active.needsReplan) return;
    const version = revision;
    timer = setTimeout(async () => {
      try {
        const changed = await active.replan();
        if (!stopped && version === revision && changed) events.update(active.progress);
      } catch {
        // Local corrections still lead to the same target if the solver fails.
        if (!stopped && version === revision && !nextScrambleMove(active.progress)) {
          retrySync = true;
          events.syncError();
        }
      }
    }, origin === "solved" && !nextScrambleMove(active.progress) ? 0 : 150);
  }

  async function load(facelets: string, remote = false) {
    clearTimeout(timer);
    loading = true;
    retrySync = false;
    const version = ++revision;
    const received = pending.length;
    try {
      const [state, initial] = await Promise.all([
        faceletsToPattern(facelets),
        !guide && origin === "current" && startFacelets && facelets !== startFacelets ? faceletsToPattern(startFacelets) : null,
      ]);
      if (stopped || revision !== version) return;
      if (!guide && origin === "current") {
        // The first hardware snapshot may arrive after the user's first turns.
        const beforeSnapshot = pending.slice(0, received);
        const start = startFacelets
          ? initial ?? state
          : beforeSnapshot.reduceRight((p, move) => p.applyMove(invertMoveNotation(move)), state);
        guide = new ScrambleGuide(start, moves);
        for (const move of beforeSnapshot) guide.turn(move);
      }
      const afterSnapshot = pending.slice(received);
      if (guide) {
        if (!guide.matches(facelets)) guide.synchronize(state);
        for (const move of afterSnapshot) guide.turn(move);
      } else {
        // Daily targets are independent of earlier turns. Plan from the latest
        // snapshot plus any newer turns, including turns between rounds.
        const current = afterSnapshot.reduce((p, move) => p.applyMove(move), state);
        guide = new ScrambleGuide(current, moves, origin);
      }
      pending = [];
    } catch {
      if (stopped || revision !== version) return;
      // A malformed packet must not leave the guide waiting on a rejected promise.
      loading = false;
      retrySync = true;
      if (!guide) startFacelets = null;
      else {
        for (const move of pending) guide.turn(move);
        pending = [];
        publish(guide);
      }
      events.syncError();
      return;
    }
    loading = false;
    publish(guide, remote && guide.matches(facelets));
  }

  if (startFacelets) void load(startFacelets);

  return {
    stop,
    get needsSnapshot() {
      return retrySync || (!guide && !loading);
    },
    turn(move: string, moveSerial?: number) {
      if (stopped) return false;
      if (moveSerial !== undefined) {
        if (serial !== undefined && !isCubeSerialAfter(serial, moveSerial)) return false;
        serial = normalizeCubeSerial(moveSerial);
      }
      if (guide && !loading) {
        revision++;
        guide.turn(move);
        publish(guide);
      } else {
        pending.push(move.replace(/'2$/, "2"));
      }
      return true;
    },
    synchronize(facelets: string, snapshotSerial: number) {
      if (stopped || (serial !== undefined && isCubeSerialAfter(snapshotSerial, serial))) return false;
      serial = normalizeCubeSerial(snapshotSerial);
      if (!loading && !retrySync && guide?.matches(facelets)) {
        if (guide.finished) publish(guide, true);
        return false;
      }
      void load(facelets, true);
      return true;
    },
  };
}
