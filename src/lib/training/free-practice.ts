const STILL_MS = 1000;
const COUNTDOWN_SECONDS = 5;

export type FreePracticeDisplay = "shuffle" | "armed" | number;

// A real turn can arrive before React renders the latest countdown value.
// Keep the decision to start the solve synchronous with the move event.
export function createFreePracticeClock(
  display: (value: FreePracticeDisplay) => void,
  requestFacelets: () => void,
  isReady: (facelets: string) => Promise<boolean>,
) {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let armed = false;
  let snapshot: string | null = null;
  let revision = 0;

  function reset() {
    if (timer !== null) clearTimeout(timer);
    timer = null;
    snapshot = null;
    revision++;
    armed = false;
    display("shuffle");
  }

  function startCountdown(facelets: string) {
    const deadline = performance.now() + STILL_MS + COUNTDOWN_SECONDS * 1000;
    function tick() {
      const left = deadline - performance.now();
      if (left <= 0) {
        timer = null;
        armed = true;
        display("armed");
        return;
      }
      const seconds = Math.ceil(left / 1000);
      timer = setTimeout(tick, left - (seconds - 1) * 1000);
      if (seconds <= COUNTDOWN_SECONDS) display(seconds);
      // Refresh during the last second so confirmation doesn't add a sixth count.
      if (seconds === 1) requestFacelets();
    }
    const version = revision;
    timer = setTimeout(async () => {
      timer = null;
      let ready: boolean;
      try {
        ready = await isReady(facelets);
      } catch {
        // Wait for a valid cube state before allowing a timed solve.
        return;
      }
      if (version === revision && ready) tick();
    }, STILL_MS);
  }

  return {
    reset,
    sync(facelets: string | null) {
      // Ignore duplicate local/remote snapshots, including rejected scrambles.
      if (snapshot === facelets) return;
      if (snapshot !== null) reset();
      snapshot = facelets;
      if (facelets !== null) startCountdown(facelets);
    },
    turn() {
      const startSolve = armed;
      reset();
      // Only the post-turn snapshot can start a new stillness window.
      return startSolve;
    },
  };
}
