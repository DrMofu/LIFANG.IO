import type { SmartCubeConnection } from './types';
/** Only drivers that can read physical state opt in. Drivers that poll or own
 * their own request/response queue (GAN) already coordinate their own reads. */
export declare function withIdleReads(conn: SmartCubeConnection): SmartCubeConnection;
//# sourceMappingURL=idle-reads.d.ts.map