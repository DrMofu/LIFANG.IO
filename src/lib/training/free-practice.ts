const PROMPT_AFTER_MS = 3000;
const STILL_MS = 1000;
const COUNTDOWN_SECONDS = 5;

export type FreePracticeDisplay = "shuffle" | "stop" | "continue" | "solved" | "armed" | number;

// A real turn can arrive before React renders the latest countdown value.
// Keep the decision to start the solve synchronous with the move event.
export function createFreePracticeClock(
  display: (value: FreePracticeDisplay) => void,
  requestFacelets: () => void,
  isReady: (facelets: string) => Promise<boolean>,
) {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let armed = false;
  // undefined waits for a snapshot, null represents a confirmed solved cube.
  let snapshot: string | null | undefined;
  let revision = 0;

  let promptTimer: ReturnType<typeof setTimeout> | null = null;
  let nextCheckAt: number | null = null;
  // Keep the last scramble instruction while more turns arrive.
  let prompt: "shuffle" | "continue" | "stop" = "shuffle";

  function cancelPending() {
    if (promptTimer !== null) clearTimeout(promptTimer);
    promptTimer = null;
    if (timer !== null) clearTimeout(timer);
    timer = null;
    snapshot = undefined;
    revision++;
    armed = false;
  }

  function reset() {
    cancelPending();
    nextCheckAt = null;
    prompt = "shuffle";
    display(prompt);
  }

  function startCountdown(facelets: string) {
    const stillAt = performance.now() + STILL_MS;
    const deadline = stillAt + COUNTDOWN_SECONDS * 1000;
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
    // Share the result if the last turn is also the one we sampled.
    let check: Promise<boolean | undefined> | undefined;
    const ready = () => check ??= isReady(facelets).catch(() => undefined);
    if (nextCheckAt !== null && nextCheckAt < stillAt) {
      promptTimer = setTimeout(async () => {
        promptTimer = null;
        nextCheckAt = performance.now() + STILL_MS;
        const enough = await ready();
        if (version !== revision || nextCheckAt === null) return;
        if (enough === true) prompt = "stop";
        else if (prompt === "stop") prompt = "continue";
        display(prompt);
      }, Math.max(0, nextCheckAt - performance.now()));
    }
    timer = setTimeout(async () => {
      timer = null;
      nextCheckAt = null;
      const enough = await ready();
      if (version !== revision || enough === undefined) return;
      prompt = enough ? "shuffle" : "continue";
      if (enough) tick();
      else display(prompt);
    }, STILL_MS);
  }

  return {
    reset,
    sync(facelets: string | null) {
      // Ignore duplicate local/remote snapshots, including rejected scrambles.
      if (snapshot === facelets) return;
      if (facelets === null) {
        reset();
        snapshot = null;
        display("solved");
        return;
      }
      if (snapshot !== undefined) {
        cancelPending();
        if (prompt === "shuffle") display(prompt);
      }
      snapshot = facelets;
      startCountdown(facelets);
    },
    turn() {
      const startSolve = armed;
      cancelPending();
      if (!startSolve) nextCheckAt ??= performance.now() + PROMPT_AFTER_MS;
      if (prompt === "shuffle") display(prompt);
      return startSolve;
    },
  };
}
