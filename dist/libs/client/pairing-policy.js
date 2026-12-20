/**
 * Pairing policy: decides what a connect() cycle does about linking, from the
 * stored session creds plus our own marker file. Pure, so it can be tested
 * without WhatsApp.
 *
 * Baileys stores a pending pairing attempt inside creds: requestPairingCode()
 * sets creds.me.id (the phone) and creds.pairingCode while registered stays
 * false. Those creds are what the server matches when the phone types the code,
 * so a reconnect during that window must reuse them, never clear them, and
 * never ask for a second code.
 *
 * A code is only worth reusing while the attempt is fresh; after the marker
 * window it is dead, and the stale half-registered session has to be cleared
 * before a new code can be requested.
 */
export const PAIR_MARKER_TTL_MS = 600000;

export function pairingPolicy({ creds, marker, now = Date.now(), pairingNumber } = {}) {
    if (creds?.registered) return { action: "registered" };

    const phone = String(pairingNumber || "").replace(/[^0-9]/g, "");
    const markerFresh = !!marker && !!marker.at && now - marker.at < PAIR_MARKER_TTL_MS;
    const credsPending = !!(creds?.pairingCode && creds?.me?.id);
    const markerMatches = !marker?.code || String(marker.code) === String(creds?.pairingCode);

    if (credsPending && markerFresh && markerMatches) {
        return { action: "reuse-creds", code: creds.pairingCode };
    }
    if (!credsPending && markerFresh) {
        return { action: "reuse-marker", code: marker.code };
    }
    if (phone) {
        return { action: "request-new", phone, clear: !!(creds?.me?.id || creds?.pairingCode) };
    }
    return { action: "wait" };
}
