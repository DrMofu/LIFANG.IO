import type { SmartCubeConnection } from './types';
import { IdleAudit } from './recovery';

/** Only drivers that can read physical state opt in. Drivers that poll or own
 * their own request/response queue (GAN) already coordinate their own reads. */
export function withIdleReads(conn: SmartCubeConnection): SmartCubeConnection {
    const { auditMs, auditEveryMoves, facelets } = conn.capabilities;
    if (!facelets || !auditMs) return conn;
    const audit = new IdleAudit(auditMs);
    let closed = false;
    let revision = 0;
    let lastCheck = 0;
    let active: { revision: number; written: Promise<void>; done: Promise<void>; finish(): void } | null = null;

    function close(): void {
        closed = true;
        audit.dispose();
        active?.finish();
    }

    function read(): Promise<void> {
        if (closed) return Promise.resolve();
        if (active) {
            if (active.revision === revision) return active.written;
            // A turn overtook the read. Coalesce callers on the next generation.
            return active.done.then(read);
        }
        let finish!: () => void;
        const response = new Promise<void>(resolve => { finish = resolve; });
        const timer = setTimeout(finish, 1000);
        const written = Promise.resolve().then(() => {
            lastCheck = revision;
            return closed ? undefined : conn.sendCommand({ type: 'REQUEST_FACELETS' });
        });
        const done = Promise.all([written, response]).then(() => {}, () => {}).finally(() => {
            clearTimeout(timer);
            active = null;
        });
        active = { revision, written, done, finish };
        return written;
    }

    const subscription = conn.events$.subscribe({
        next(event) {
            if (event.type === 'DISCONNECT') close();
            if (event.type === 'FACELETS' && event.source === 'device') {
                lastCheck = revision;
                active?.finish();
            }
            if (event.type === 'MOVE' && !event.recovered && !closed) {
                revision++;
                audit.noteMove(read);
                // Only protocols without history opt in. Never queue a burst
                // check behind an outstanding read or delay delivery of MOVE.
                if (auditEveryMoves && !active && revision - lastCheck >= auditEveryMoves) {
                    void read().catch(() => {});
                }
            }
        },
        error: close,
        complete: close,
    });

    return {
        deviceName: conn.deviceName, deviceMAC: conn.deviceMAC, protocol: conn.protocol,
        capabilities: conn.capabilities, events$: conn.events$,
        resetCubeState: conn.resetCubeState?.bind(conn),
        sendCommand: command => command.type === 'REQUEST_FACELETS' ? read() : conn.sendCommand(command),
        disconnect: () => {
            close();
            subscription.unsubscribe();
            return conn.disconnect();
        },
    };
}
