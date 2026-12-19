import { proto, BufferJSON, initAuthCreds } from "baileys";
export const useMultiAuthState = async (Database) => {
    const fixFileName = (fileName) => fileName.replace(/\//g, "__")?.replace(/:/g, "-");
    const keyCache = new Map();
    const writeData = async (data, fileName) => {
        try {
            const sessionId = fixFileName(fileName);
            const session = JSON.stringify(data, BufferJSON.replacer);
            await Database.session.upsert({
                where: { sessionId },
                update: { sessionId, session },
                create: { sessionId, session },
            });
        }
        catch { }
    };
    const readData = async (fileName) => {
        const cacheKey = fixFileName(fileName);
        if (keyCache.has(cacheKey)) {
            return keyCache.get(cacheKey);
        }
        try {
            const data = await Database.session.findFirst({
                where: { sessionId: cacheKey },
            });
            if (!data?.session)
                return null;
            const parsed = JSON.parse(data.session, BufferJSON.reviver);
            keyCache.set(cacheKey, parsed);
            return parsed;
        }
        catch {
            return null;
        }
    };
    const removeData = async (fileName) => {
        keyCache.delete(fixFileName(fileName));
        try {
            const sessionId = fixFileName(fileName);
            await Database.session.delete({ where: { sessionId } });
        }
        catch { }
    };
    const creds = (await readData("creds")) || initAuthCreds();
    return {
        state: {
            creds,
            keys: {
                get: async (type, ids) => {
                    const data = {};
                    await Promise.all(ids.map(async (id) => {
                        let value = await readData(`${type}-${id}`);
                        if (type === "app-state-sync-key" && value)
                            value =
                                proto.Message.AppStateSyncKeyData.fromObject(value);
                        if (value !== undefined && value !== null)
                            data[id] = value;
                    }));
                    return data;
                },
                set: async (data) => {
                    const tasks = [];
                    for (const category in data) {
                        for (const id in data[category]) {
                            const value = data[category][id];
                            const file = `${category}-${id}`;
                            const cacheKey = fixFileName(file);
                            if (value) {
                                keyCache.set(cacheKey, value);
                            }
                            else {
                                keyCache.delete(cacheKey);
                            }
                            tasks.push(value ? writeData(value, file) : removeData(file));
                        }
                    }
                    Promise.allSettled(tasks).catch(() => { });
                },
            },
        },
        saveCreds: async () => {
            try {
                keyCache.set(fixFileName("creds"), creds);
                await writeData(creds, "creds");
            }
            catch { }
        },
        clearState: async () => {
            try {
                keyCache.clear();
                await Database.session.deleteMany({});
            }
            catch { }
        },
    };
};
export const useSingleAuthState = async (Database) => {
    const KEY_MAP = {
        "identity-key": "identityKeys",
        "pre-key": "preKeys",
        session: "sessions",
        "sender-key": "senderKeys",
        "app-state-sync-key": "appStateSyncKeys",
        "app-state-sync-version": "appStateVersions",
        "sender-key-memory": "senderKeyMemory",
        "device-list": "deviceLists",
        "lid-mapping": "lidMappings",
        "tctoken": "tcTokens",
    };
    let creds;
    let keys = {};
    const storedCreds = await Database.session.findFirst({
        where: {
            sessionId: "creds",
        },
    });
    if (storedCreds && storedCreds.session) {
        const parsedCreds = JSON.parse(storedCreds.session, BufferJSON.reviver);
        creds = parsedCreds.creds;
        keys = parsedCreds.keys;
    }
    else {
        if (!storedCreds)
            await Database.session.create({
                data: {
                    sessionId: "creds",
                },
            });
        creds = initAuthCreds();
    }
    const saveCreds = async () => {
        try {
            const session = JSON.stringify({ creds, keys }, BufferJSON.replacer);
            await Database.session.update({
                where: { sessionId: "creds" },
                data: { session },
            });
        }
        catch { }
    };
    return {
        state: {
            creds,
            keys: {
                get: (type, ids) => {
                    const key = KEY_MAP[type];
                    return ids.reduce((dict, id) => {
                        const value = keys[key]?.[id];
                        if (value) {
                            if (type === "app-state-sync-key")
                                dict[id] =
                                    proto.Message.AppStateSyncKeyData.fromObject(value);
                            dict[id] = value;
                        }
                        return dict;
                    }, {});
                },
                set: async (data) => {
                    for (const _key in data) {
                        const key = KEY_MAP[_key];
                        keys[key] = keys[key] || {};
                        Object.assign(keys[key], data[_key]);
                    }
                    try {
                        await saveCreds();
                    }
                    catch { }
                },
            },
        },
        saveCreds,
        clearState: async () => {
            try {
                await Database.session.delete({
                    where: { sessionId: "creds" },
                });
            }
            catch { }
        },
    };
};
