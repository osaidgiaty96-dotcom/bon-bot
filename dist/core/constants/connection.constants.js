export const CONNECTION_CONFIG = {
    MAX_RETRY_ATTEMPTS: 2,
    RECONNECT_DELAY: 3000,
    QR_TIMEOUT: 60000,
};
export const DISCONNECT_MESSAGES = {
    500: "Bad Session",
    428: "Connection Closed",
    408: "Connection Lost / Timed Out",
    440: "Connection Replaced",
    401: "Logged Out",
    515: "Restart Required",
    411: "Multidevice Mismatch",
    403: "Forbidden",
    503: "Unavailable Service",
};
export const RECONNECT_REASONS = [
    428,
    408,
    515,
];
export const RESCAN_REASONS = [
    401,
];
export const RETRY_REASONS = [
    500,
    411,
    403,
    503,
];
export function shouldReconnect(reason) {
    return RECONNECT_REASONS.includes(reason);
}
export function shouldRescan(reason) {
    return RESCAN_REASONS.includes(reason);
}
export function canRetry(reason, attempts) {
    return (RETRY_REASONS.includes(reason) &&
        attempts < CONNECTION_CONFIG.MAX_RETRY_ATTEMPTS);
}
export function getDisconnectMessage(reason) {
    return DISCONNECT_MESSAGES[reason] || `Unknown Reason (${reason})`;
}
