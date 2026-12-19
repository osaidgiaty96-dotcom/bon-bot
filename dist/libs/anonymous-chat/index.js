export const waitingQueue = [];
export const anonChatSessions = new Map();
export function joinQueue(jid) {
    if (!waitingQueue.includes(jid)) {
        waitingQueue.push(jid);
    }
}
export function leaveQueue(jid) {
    const idx = waitingQueue.indexOf(jid);
    if (idx !== -1)
        waitingQueue.splice(idx, 1);
}
export function isInSession(jid) {
    return anonChatSessions.has(jid);
}
export function isInQueue(jid) {
    return waitingQueue.includes(jid);
}
export function getPartner(jid) {
    return anonChatSessions.get(jid);
}
function pairUsers(jidA, jidB) {
    anonChatSessions.set(jidA, jidB);
    anonChatSessions.set(jidB, jidA);
}
export function tryMatch() {
    if (waitingQueue.length >= 2) {
        const jidA = waitingQueue.shift();
        const jidB = waitingQueue.shift();
        pairUsers(jidA, jidB);
        return [jidA, jidB];
    }
    return null;
}
export function endSession(jid) {
    const partner = anonChatSessions.get(jid) ?? null;
    anonChatSessions.delete(jid);
    if (partner)
        anonChatSessions.delete(partner);
    return partner;
}
