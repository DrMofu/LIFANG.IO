// Brotli is decoded by HTTP. A static mirror can omit the encoding header,
// in which case the bytes are neither an LFM1/LFM2/LFG2 payload nor a gzip stream.
async function readAsset(name: string, signal: AbortSignal): Promise<ArrayBuffer> {
  const response = await fetch("/fingertricks/" + name, { signal });
  if (!response.ok) throw Error("Failed to load " + name);
  const bytes = await response.arrayBuffer();
  const header = new Uint8Array(bytes);
  if (header[0] !== 31 || header[1] !== 139) {
    const fallback = name.replace(/\.br(?=\?|$)/, ".gz");
    if (fallback !== name) {
      const magic = String.fromCharCode(...header.subarray(0, 4));
      if (magic !== "LFM1" && magic !== "LFM2" && magic !== "LFG2") return readAsset(fallback, signal);
    }
    return bytes;
  }
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"), { signal });
  return new Response(stream).arrayBuffer();
}

// A formula switch can hand an in-flight download to the next stage. Cancel
// only when the last consumer leaves. Never cache a failed or cancelled load.
export function assetLoader<T>(name: string, decode: (bytes: ArrayBuffer) => T) {
  let cached: T | undefined;
  let pending: { controller: AbortController; promise: Promise<T>; users: number } | undefined;

  return async (signal?: AbortSignal): Promise<T> => {
    signal?.throwIfAborted();
    if (cached !== undefined) return cached;
    if (!pending) {
      const controller = new AbortController();
      const promise = readAsset(name, controller.signal).then(bytes => {
        controller.signal.throwIfAborted();
        return cached = decode(bytes);
      }).finally(() => {
        if (pending?.controller === controller) pending = undefined;
      });
      pending = { controller, promise, users: 0 };
    }
    const job = pending;
    job.users++;
    let cancel: (() => void) | undefined;
    try {
      if (!signal) return await job.promise;
      return await new Promise<T>((resolve, reject) => {
        cancel = () => reject(signal.reason);
        signal.addEventListener("abort", cancel, { once: true });
        job.promise.then(resolve, reject);
      });
    } finally {
      if (cancel) signal?.removeEventListener("abort", cancel);
      if (--job.users === 0 && pending === job) {
        // React unmounts the old formula before mounting its replacement.
        setTimeout(() => {
          if (job.users === 0 && pending === job) {
            pending = undefined;
            job.controller.abort();
          }
        }, 0);
      }
    }
  };
}

export const loadGlove = assetLoader(process.env.FINGERTRICK_GLOVE ?? "glove-v2.bin.br", bytes => bytes);
