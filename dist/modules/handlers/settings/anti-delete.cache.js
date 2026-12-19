const TTL_MS = 5 * 60 * 1000;
const MAX_ENTRIES = 1000;
const store = new Map();
function evictOldestIfFull() {
    if (store.size < MAX_ENTRIES)
        return;
    const firstKey = store.keys().next().value;
    if (firstKey !== undefined)
        store.delete(firstKey);
}
function trim(message) {
    if (!message?.key || !message.message)
        return null;
    return {
        key: message.key,
        message: message.message,
        pushName: message.pushName,
    };
}
export const antiDeleteCache = {
    put(message) {
        const id = message?.key?.id;
        if (!id)
            return;
        const trimmed = trim(message);
        if (!trimmed)
            return;
        evictOldestIfFull();
        store.set(id, { msg: trimmed, cachedAt: Date.now() });
    },
    get(id) {
        if (!id)
            return null;
        const entry = store.get(id);
        if (!entry)
            return null;
        if (Date.now() - entry.cachedAt > TTL_MS) {
            store.delete(id);
            return null;
        }
        return entry.msg;
    },
    delete(id) {
        if (!id)
            return;
        store.delete(id);
    },
    size() {
        return store.size;
    },
};
