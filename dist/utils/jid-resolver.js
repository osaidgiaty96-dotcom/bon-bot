const LID_SUFFIXES = ["@lid", "@hosted.lid"];
const PN_SUFFIXES = ["@s.whatsapp.net", "@hosted"];
const NEGATIVE_CACHE_TTL_MS = 60 * 1000;
function stripDevice(user) {
    const colon = user.indexOf(":");
    return colon === -1 ? user : user.slice(0, colon);
}
function jidUser(jid) {
    const at = jid.indexOf("@");
    if (at === -1)
        return stripDevice(jid);
    return stripDevice(jid.slice(0, at));
}
function isLid(jid) {
    return LID_SUFFIXES.some((suffix) => jid.endsWith(suffix));
}
function isPn(jid) {
    return PN_SUFFIXES.some((suffix) => jid.endsWith(suffix));
}
function jidServer(jid) {
    const at = jid.indexOf("@");
    return at === -1 ? "" : jid.slice(at + 1);
}
function decodeJidSync(jid) {
    if (!jid)
        return "";
    const at = jid.indexOf("@");
    if (at === -1)
        return jid.trim();
    const user = stripDevice(jid.slice(0, at));
    const server = jid.slice(at + 1);
    return `${user}@${server}`.trim();
}
const lidUserToPnCache = new Map();
const lidNegativeCache = new Map();
function cacheLidPn(lidUser, pnJid) {
    if (!lidUser || !pnJid)
        return;
    lidUserToPnCache.set(lidUser, pnJid);
    lidNegativeCache.delete(lidUser);
}
function markLidUnknown(lidUser) {
    if (!lidUser)
        return;
    lidNegativeCache.set(lidUser, Date.now() + NEGATIVE_CACHE_TTL_MS);
}
function isLidNegativelyCached(lidUser) {
    const expiry = lidNegativeCache.get(lidUser);
    if (!expiry)
        return false;
    if (expiry < Date.now()) {
        lidNegativeCache.delete(lidUser);
        return false;
    }
    return true;
}
export function indexGroupMetaForLidResolution(meta) {
    if (!meta?.participants?.length)
        return;
    for (const p of meta.participants) {
        const phoneNumber = p?.phoneNumber || (p?.id && isPn(p.id) ? p.id : null);
        if (!phoneNumber)
            continue;
        const decodedPn = decodeJidSync(phoneNumber);
        if (p.lid && isLid(p.lid)) {
            cacheLidPn(jidUser(p.lid), decodedPn);
        }
        if (p.id && isLid(p.id)) {
            cacheLidPn(jidUser(p.id), decodedPn);
        }
    }
}
function tryResolveSync(jid) {
    if (!jid)
        return "";
    if (isPn(jid))
        return decodeJidSync(jid);
    if (!isLid(jid))
        return decodeJidSync(jid);
    const cached = lidUserToPnCache.get(jidUser(jid));
    return cached ?? null;
}
export async function resolveToPnJid(Chisato, jid, fallbackGroupMeta) {
    const sync = tryResolveSync(jid);
    if (sync !== null)
        return sync;
    const lidJid = jid;
    const lidU = jidUser(lidJid);
    if (isLidNegativelyCached(lidU)) {
        if (fallbackGroupMeta?.participants?.length) {
            indexGroupMetaForLidResolution(fallbackGroupMeta);
            const cached = lidUserToPnCache.get(lidU);
            if (cached)
                return cached;
        }
        return decodeJidSync(lidJid);
    }
    try {
        const signalRepo = Chisato.signalRepository;
        const pn = await signalRepo?.lidMapping?.getPNForLID?.(lidJid);
        if (pn) {
            const decoded = decodeJidSync(pn);
            if (decoded) {
                cacheLidPn(lidU, decoded);
                return decoded;
            }
        }
    }
    catch {
    }
    if (fallbackGroupMeta?.participants?.length) {
        indexGroupMetaForLidResolution(fallbackGroupMeta);
        const cached = lidUserToPnCache.get(lidU);
        if (cached)
            return cached;
    }
    markLidUnknown(lidU);
    return decodeJidSync(lidJid);
}
export async function resolveAllToPnJids(Chisato, jids, fallbackGroupMeta) {
    if (!jids?.length)
        return [];
    if (fallbackGroupMeta)
        indexGroupMetaForLidResolution(fallbackGroupMeta);
    const result = new Array(jids.length);
    const unresolvedIdx = [];
    const lidsToBatch = new Set();
    for (let i = 0; i < jids.length; i++) {
        const jid = jids[i];
        const sync = tryResolveSync(jid);
        if (sync !== null) {
            result[i] = sync;
            continue;
        }
        const lidU = jidUser(jid);
        if (!isLidNegativelyCached(lidU)) {
            lidsToBatch.add(jid);
        }
        unresolvedIdx.push(i);
    }
    if (lidsToBatch.size) {
        try {
            const signalRepo = Chisato.signalRepository;
            const mappings = await signalRepo?.lidMapping?.getPNsForLIDs?.([...lidsToBatch]);
            if (mappings?.length) {
                for (const entry of mappings) {
                    cacheLidPn(jidUser(entry.lid), decodeJidSync(entry.pn));
                }
            }
        }
        catch {
        }
    }
    for (const i of unresolvedIdx) {
        const jid = jids[i];
        const lidU = jidUser(jid);
        const cached = lidUserToPnCache.get(lidU);
        if (cached) {
            result[i] = cached;
        }
        else {
            markLidUnknown(lidU);
            result[i] = decodeJidSync(jid);
        }
    }
    return result;
}
export function resolveToPnJidSync(jid) {
    return tryResolveSync(jid) ?? decodeJidSync(jid);
}
const _server = jidServer;
export const __internals = { jidUser, isLid, isPn, _server, decodeJidSync };
