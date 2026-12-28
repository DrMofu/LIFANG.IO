import type { FingertrickClip, PlaybackFrame } from "./playback";

const LOOP_PAUSE_SECONDS = 2;

// Transport owns wall time, looping and manual step boundaries. The provider
// only sees a position on the clip's unscaled timeline.
export function createPlayer(clip: FingertrickClip) {
  let cursor = 0;
  let heldSeconds = 0;
  let stopAt: number | undefined;
  let playing = false;
  const { steps, duration } = clip;
  const recovery = clip.sampleRecovery ? clip.recoveryDuration ?? 0 : 0;
  const end = duration + recovery;

  function seek(seconds: number) {
    cursor = Math.max(0, Math.min(duration, seconds));
    heldSeconds = 0;
    playing = false;
    stopAt = undefined;
  }

  return {
    clip, seek,
    get time() { return Math.min(cursor, duration); },
    get playing() { return playing; },
    get stoppedOnStep() { return cursor === stopAt; },
    sample(): PlaybackFrame {
      return cursor > duration && clip.sampleRecovery
        ? clip.sampleRecovery(cursor === end ? recovery : cursor - duration) : clip.sample(cursor);
    },
    toggle() {
      if (cursor === stopAt) stopAt = undefined;
      if (!playing && cursor === duration && !heldSeconds) cursor = 0;
      playing = !playing;
    },
    previous() {
      seek(steps.findLast(step => step.end < Math.min(cursor, duration))?.end ?? 0);
    },
    next() {
      const next = steps.find(step => step.end > cursor);
      if (next) {
        stopAt = next.end;
        playing = true;
      }
    },
    playStep(index: number) {
      seek(steps[index].start);
      stopAt = steps[index].end;
      playing = true;
    },
    advance(elapsedSeconds: number, speed = 1) {
      if (!playing) return false;
      if (stopAt !== undefined) {
        cursor += elapsedSeconds * speed;
        if (cursor >= stopAt) {
          cursor = stopAt;
          playing = false;
        }
        return true;
      }

      // Hold the final pose in real time, even when the playback speed changes.
      const previous = cursor;
      const motionSeconds = end / speed;
      const elapsed = (cursor / speed + heldSeconds + elapsedSeconds) % (motionSeconds + LOOP_PAUSE_SECONDS);
      cursor = elapsed >= motionSeconds ? end : elapsed * speed;
      heldSeconds = Math.max(0, elapsed - motionSeconds);
      return cursor !== previous;
    },
  };
}
