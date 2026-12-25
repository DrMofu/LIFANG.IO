import { CubieCube } from './cubie-cube';
export declare function readCube(facelets: string): CubieCube | null;
export declare function isCubeSnapshot(facelets: string): boolean;
export declare function applyTurn(facelets: string, move: string): string | null;
/** The caller must establish a single gap or a stable device read first. */
export declare function inferSingleMissingMove(before: string, after: string): {
    face: number;
    direction: number;
    move: string;
} | null;
/** Give a delayed notification a chance to catch up with a device snapshot. */
export declare class PendingSnapshot<T> {
    private value;
    private timer;
    get pending(): T | null;
    defer(value: T, callback: (value: T) => void, delay?: number): void;
    clear(): void;
}
type Audit = (isStable: () => boolean) => Promise<void>;
/** Run at most one trailing read. A turn during the read invalidates its evidence. */
export declare class IdleAudit {
    private readonly idleMs;
    private version;
    private timer;
    private running;
    private waiting;
    constructor(idleMs: number);
    noteMove(request: Audit): void;
    dispose(): void;
    private run;
}
export {};
//# sourceMappingURL=recovery.d.ts.map