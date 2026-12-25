export interface MoyuMoveHistory {
    sequence: number;
    /** Latest turn first. Codes retain their wire representation. */
    codes: number[];
    timeOffsets: number[];
}
/** MoYu MY22 uses six 3-bit turns; MY3 uses five 5-bit turns. */
export declare function decodeMoyuMoveHistory(bits: string, cubeSize: 2 | 3): MoyuMoveHistory | null;
//# sourceMappingURL=moyu32-move-history.d.ts.map