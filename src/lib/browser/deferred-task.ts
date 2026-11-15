export function createDeferredTask(delayMs = 500) {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let pending: (() => void) | null = null;

  function cancel() {
    if (timer !== null) clearTimeout(timer);
    timer = null;
    pending = null;
  }

  function flush() {
    const task = pending;
    cancel();
    task?.();
  }

  return {
    schedule(task: () => void) {
      pending = task;
      if (timer === null) timer = setTimeout(flush, delayMs);
    },
    flush,
    cancel,
  };
}
