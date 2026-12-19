const STILL_MS = 1000;
const COUNTDOWN_SECONDS = 5;

export type FreePracticeDisplay = "shuffle" | "armed" | number;

// A real turn can arrive before React renders the latest countdown value.
// Keep the decision to start the solve synchronous with the move event.
export function createFreePracticeClock(
  display: (value: FreePracticeDisplay) => void,
  requestFacelets: () => void,
) {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let armed = false;

  function reset() {
    if (timer !== null) clearTimeout(timer);
    timer = null;
    armed = false;
    display("shuffle");
  }

  function startCountdown() {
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
    timer = setTimeout(tick, STILL_MS);
  }

  return {
    reset,
    sync(solved: boolean) {
      if (solved) reset();
      // Repeated snapshots are not new turns.
      else if (timer === null && !armed) startCountdown();
    },
    turn() {
      const startSolve = armed;
      const scrambling = timer !== null;
      reset();
      if (scrambling) startCountdown();
      return startSolve;
    },
  };
}
