export function createSnapshotStore<T>(initialValue: T) {
  let value = initialValue;
  const listeners = new Set<() => void>();

  return {
    getSnapshot: () => value,
    getServerSnapshot: () => initialValue,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    setSnapshot(next: T | ((previous: T) => T)) {
      const resolved = typeof next === "function" ? (next as (previous: T) => T)(value) : next;
      if (Object.is(value, resolved)) return;
      value = resolved;
      listeners.forEach((listener) => listener());
    },
  };
}

export type SnapshotStore<T> = ReturnType<typeof createSnapshotStore<T>>;
