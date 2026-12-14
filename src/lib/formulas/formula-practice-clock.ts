type MoveTimestamp = {
  serial: number;
  cubeTimestamp?: number | null;
  receivedAt?: number;
};

type TimedMove = MoveTimestamp & { receivedAt: number };

const CLOCK_WRAP_MS = 2 ** 32;

/** Prefer hardware time. Missing endpoints use local receipt times from the same round. */
export class FormulaPracticeClock {
  private first: TimedMove | null = null;
  private last: TimedMove | null = null;
  private previousHardwareTime: number | null = null;
  private hardwareElapsed = 0;
  private displayStart: number | null = null;
  private valid = true;

  reset() {
    this.first = null;
    this.last = null;
    this.previousHardwareTime = null;
    this.hardwareElapsed = 0;
    this.displayStart = null;
    this.valid = true;
  }

  record(signal: MoveTimestamp, handledAt: number) {
    if (!this.valid) return;
    const receivedAt = typeof signal.receivedAt === "number" && Number.isFinite(signal.receivedAt)
      ? Math.min(signal.receivedAt, handledAt) : handledAt;
    this.displayStart ??= receivedAt;
    const { serial, cubeTimestamp } = signal;
    if (!Number.isInteger(serial) || serial < 0 || serial > 0xffff
      || (this.last && ((serial - this.last.serial) & 0xff) !== 1)
      || (cubeTimestamp != null && (!Number.isFinite(cubeTimestamp) || cubeTimestamp < 0 || cubeTimestamp > Number.MAX_SAFE_INTEGER))) {
      this.valid = false;
      return;
    }

    const move = { serial, cubeTimestamp, receivedAt };
    this.first ??= move;
    this.last = move;
    // Recovered moves still advance the serial, but cannot anchor the hardware clock.
    if (cubeTimestamp == null) return;
    if (this.previousHardwareTime !== null) {
      let delta = cubeTimestamp - this.previousHardwareTime;
      // A real 32-bit wrap is distinct from a clock reset or reordered event.
      if (delta < 0 && this.previousHardwareTime >= CLOCK_WRAP_MS * 0.9375 && cubeTimestamp < CLOCK_WRAP_MS * 0.0625) {
        delta += CLOCK_WRAP_MS;
      }
      if (delta < 0) {
        this.valid = false;
        return;
      }
      this.hardwareElapsed += delta;
      if (delta > 0 && this.first.cubeTimestamp != null) this.displayStart = receivedAt - this.hardwareElapsed;
    }
    this.previousHardwareTime = cubeTimestamp;
  }

  displayElapsed(now: number) {
    return this.displayStart === null ? 0 : Math.max(0, now - this.displayStart);
  }

  finish(): number | null {
    if (!this.valid || !this.first || !this.last) return null;
    const elapsed = this.first.cubeTimestamp == null || this.last.cubeTimestamp == null
      ? this.last.receivedAt - this.first.receivedAt
      : this.hardwareElapsed;
    return Number.isFinite(elapsed) && elapsed > 0 ? elapsed : null;
  }
}
