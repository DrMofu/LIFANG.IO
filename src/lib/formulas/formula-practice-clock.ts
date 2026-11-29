type MoveTimestamp = {
  serial: number;
  cubeTimestamp?: number | null;
  receivedAt?: number;
};

const CLOCK_WRAP_MS = 2 ** 32;

/** Score hardware time, never the time spent dispatching a delayed batch. */
export class FormulaPracticeClock {
  private previous: number | null = null;
  private previousSerial: number | null = null;
  private elapsed = 0;
  private receivedAt = 0;
  private moves = 0;
  private valid = true;

  reset() {
    this.previous = null;
    this.previousSerial = null;
    this.elapsed = 0;
    this.receivedAt = 0;
    this.moves = 0;
    this.valid = true;
  }

  record(signal: MoveTimestamp, handledAt: number) {
    if (!this.valid) return;
    const timestamp = signal.cubeTimestamp;
    if (typeof timestamp !== "number" || !Number.isFinite(timestamp) || timestamp < 0 || timestamp > Number.MAX_SAFE_INTEGER
      || !Number.isInteger(signal.serial) || signal.serial < 0 || signal.serial > 0xffff) {
      this.valid = false;
      return;
    }
    if (this.previous !== null) {
      let delta = timestamp - this.previous;
      // A real 32-bit wrap is distinct from a clock reset or reordered event.
      if (delta < 0 && this.previous >= CLOCK_WRAP_MS * 0.9375 && timestamp < CLOCK_WRAP_MS * 0.0625) {
        delta += CLOCK_WRAP_MS;
      }
      if (delta < 0 || ((signal.serial - this.previousSerial!) & 0xff) !== 1) {
        this.valid = false;
        return;
      }
      this.elapsed += delta;
    }
    this.previous = timestamp;
    this.previousSerial = signal.serial;
    this.moves++;
    this.receivedAt = typeof signal.receivedAt === "number" && Number.isFinite(signal.receivedAt)
      ? Math.min(signal.receivedAt, handledAt) : handledAt;
  }

  displayElapsed(now: number) {
    if (!this.valid) return Number.NaN;
    return this.moves === 0 ? 0 : this.elapsed + Math.max(0, now - this.receivedAt);
  }

  finish(): number | null {
    return this.valid && this.moves > 1 && Number.isFinite(this.elapsed) && this.elapsed > 0 ? this.elapsed : null;
  }
}
