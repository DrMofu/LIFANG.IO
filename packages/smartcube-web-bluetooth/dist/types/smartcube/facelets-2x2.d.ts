import { CubieCube } from './cubie-cube';
/** Parse a physically possible 2×2 state. Corner permutation parity is unrestricted. */
export declare function parse2x2Facelets(facelets: string): CubieCube | null;
/** Project the corners of the shared cubie representation to 24 row-major stickers. */
export declare function to2x2Facelets(cube: CubieCube): string;
//# sourceMappingURL=facelets-2x2.d.ts.map