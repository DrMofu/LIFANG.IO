import { CubieCube } from './cubie-cube';

const FACES = 'URFDLB';

// fromFacelet accepts arbitrary centre colours. Recovery must instead compare
// the same physical coordinate system, with each cubie present exactly once.
export function readCube(facelets: string): CubieCube | null {
    if (facelets.length !== 54) return null;
    const cube = new CubieCube();
    if (cube.fromFacelet(facelets) === -1 || cube.toFaceCube() !== facelets) return null;
    if (new Set(cube.ca.map(c => c & 7)).size !== 8 ||
        new Set(cube.ea.map(e => e >> 1)).size !== 12) return null;
    return cube;
}

export function isCubeSnapshot(facelets: string): boolean {
    return readCube(facelets) !== null;
}

export function applyTurn(facelets: string, move: string): string | null {
    if (!/^[URFDLB][2']?$/.test(move)) return null;
    const before = readCube(facelets);
    if (!before) return null;
    const result = new CubieCube();
    const index = FACES.indexOf(move[0]) * 3 + (move[1] === "'" ? 2 : move[1] === '2' ? 1 : 0);
    CubieCube.CubeMult(before, CubieCube.moveCube[index], result);
    return result.toFaceCube();
}

/** The caller must establish a single gap or a stable device read first. */
export function inferSingleMissingMove(before: string, after: string) {
    if (before === after || after.length !== 54) return null;
    const base = readCube(before);
    if (!base) return null;
    const result = new CubieCube();
    let match: { face: number; direction: number; move: string } | null = null;
    for (let face = 0; face < 6; face++) {
        for (let direction = 0; direction < 2; direction++) {
            CubieCube.CubeMult(base, CubieCube.moveCube[3 * face + 2 * direction], result);
            if (result.toFaceCube() !== after) continue;
            if (match) return null;
            match = { face, direction, move: FACES[face] + (direction ? "'" : '') };
        }
    }
    return match;
}

/** Give a delayed notification a chance to catch up with a device snapshot. */
export class PendingSnapshot<T> {
    private value: T | null = null;
    private timer: ReturnType<typeof setTimeout> | null = null;

    get pending(): T | null { return this.value; }

    defer(value: T, callback: (value: T) => void, delay = 100): void {
        this.clear();
        this.value = value;
        this.timer = setTimeout(() => {
            this.timer = null;
            this.value = null;
            callback(value);
        }, delay);
    }

    clear(): void {
        if (this.timer !== null) clearTimeout(this.timer);
        this.timer = null;
        this.value = null;
    }
}

type Audit = (isStable: () => boolean) => Promise<void>;

/** Run at most one trailing read. A turn during the read invalidates its evidence. */
export class IdleAudit {
    private version = 0;
    private timer = new PendingSnapshot<Audit>();
    private running = false;
    private waiting: Audit | null = null;

    constructor(private readonly idleMs: number) {}

    noteMove(request: Audit): void {
        this.version++;
        this.waiting = null;
        this.timer.defer(request, ready => {
            this.waiting = ready;
            this.run();
        }, this.idleMs);
    }

    dispose(): void {
        this.version++;
        this.timer.clear();
        this.waiting = null;
    }

    private run(): void {
        if (this.running || !this.waiting) return;
        const request = this.waiting;
        const ticket = this.version;
        this.waiting = null;
        this.running = true;
        void request(() => ticket === this.version).catch(() => {
            // Optional read. A future turn may retry it.
        }).finally(() => {
            this.running = false;
            this.run();
        });
    }
}
