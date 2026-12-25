type MoveTimestamp = {
  serial: number;
  cubeTimestamp?: number | null;
  localTimestamp?: number | null;
  receivedAt?: number;
  recovered?: "history" | "inferred";
  incomplete?: true;
  clockDiscontinuity?: true;
};

export type TimedTurn = {
  index: number;
  serial: number;
  moves: number;
  localMs: number;
  hardwareMs: number | null;
  recovered: boolean;
};

const CLOCK_WRAP_MS = 2 ** 32;

/** Use receipt time for the whole round when either endpoint lacks a device clock. */
export class CubePracticeClock {
  private turns: TimedTurn[] = [];
  private previousHardwareTime: number | null = null;
  private hardwareElapsed = 0;
  private localStart: number | null = null;
  private displayStart: number | null = null;
  private invalidFrom = Infinity;
  private localOnly = false;

  // Inspection expiry can start the timer before the first turn arrives.
  reset(start: number | null = null) {
    this.turns = [];
    this.previousHardwareTime = null;
    this.hardwareElapsed = 0;
    this.localStart = start;
    this.displayStart = start;
    this.invalidFrom = Infinity;
    this.localOnly = false;
  }

  invalidate() {
    this.invalidFrom = 0;
  }

  record(signal: MoveTimestamp, handledAt: number, moves = 0) {
    const receipt = signal.receivedAt ?? signal.localTimestamp;
    const receivedAt = typeof receipt === "number" && Number.isFinite(receipt) ? Math.min(receipt, handledAt) : handledAt;
    this.localStart ??= receivedAt;
    this.displayStart ??= this.localStart;
    const { serial, cubeTimestamp } = signal;
    const last = this.turns.at(-1);
    // An omitted interval corrupts every later cumulative timestamp of this
    // round. A discontinuity *before* the first turn does not affect its span.
    if (last && signal.clockDiscontinuity) {
      this.localOnly = true;
      this.displayStart = this.localStart;
    }
    const invalidTime = !this.localOnly && cubeTimestamp != null &&
      (!Number.isFinite(cubeTimestamp) || cubeTimestamp < 0 || cubeTimestamp > Number.MAX_SAFE_INTEGER);
    if (signal.incomplete || invalidTime || !Number.isInteger(serial) || serial < 0 || serial > 0xffff
      || (last && ((serial - last.serial) & 0xff) !== 1)) {
      this.invalidFrom = Math.min(this.invalidFrom, this.turns.length);
    }

    const localMs = Math.max(0, receivedAt - this.localStart);
    if (!last) this.hardwareElapsed = localMs;
    let hardwareMs: number | null = null;
    if (!this.localOnly && this.invalidFrom === Infinity && cubeTimestamp != null) {
      if (this.previousHardwareTime !== null) {
        let delta = cubeTimestamp - this.previousHardwareTime;
        // Only the end-to-start transition is a wrap. A reset or backwards jump invalidates the score.
        if (delta < 0 && this.previousHardwareTime >= CLOCK_WRAP_MS * 0.9375 && cubeTimestamp < CLOCK_WRAP_MS * 0.0625) {
          delta += CLOCK_WRAP_MS;
        }
        if (delta < 0) this.invalidFrom = this.turns.length;
        else this.hardwareElapsed += delta;
        if (delta > 0 && this.turns[0].hardwareMs != null) this.displayStart = receivedAt - this.hardwareElapsed;
      }
      this.previousHardwareTime = cubeTimestamp;
      if (this.invalidFrom === Infinity && (!last || this.turns[0].hardwareMs != null)) hardwareMs = this.hardwareElapsed;
    }
    this.turns.push({
      index: this.turns.length, serial, moves, localMs, hardwareMs,
      recovered: !!signal.recovered || signal.localTimestamp === null,
    });
  }

  // Local facelet reconstruction may finish several turns behind the input stream.
  at(serial?: number) {
    return serial == null ? this.turns.at(-1) : this.turns.findLast(turn => ((turn.serial - serial) & 0xff) === 0);
  }

  displayElapsed(now: number) {
    return this.displayStart === null ? 0 : Math.max(0, now - this.displayStart);
  }

  finish(end = this.turns.at(-1)): number | null {
    if (!end || end.index >= this.invalidFrom) return null;
    // A recovered packet's arrival time is not the time of its missing turn.
    if (end.hardwareMs == null && (this.turns[0].recovered || end.recovered)) return null;
    const elapsed = end.hardwareMs ?? end.localMs;
    return Number.isFinite(elapsed) && elapsed > 0 ? elapsed : null;
  }

  /** Align replay and splits to the same endpoints as the final score. */
  timeline(end: TimedTurn) {
    const hardware = end.hardwareMs != null;
    const result = new Array<number>(end.index + 1);
    let lower = 0;
    for (let i = 0; i <= end.index; i++) {
      const turn = this.turns[i];
      if (hardware && turn.hardwareMs != null) lower = turn.hardwareMs;
      result[i] = hardware ? turn.hardwareMs ?? Math.max(lower, turn.localMs) : turn.localMs;
    }
    // Receipts for recovered turns may arrive after the following live turn.
    // Bound their display positions without changing the raw device timestamps.
    for (let i = end.index - 1; i >= 0; i--) {
      result[i] = Math.min(result[i], result[i + 1]);
    }
    return result;
  }
}
