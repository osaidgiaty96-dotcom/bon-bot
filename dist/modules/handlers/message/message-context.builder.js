import { indexGroupMetaForLidResolution } from "../../../utils/jid-resolver.js";
import { BOT } from "../../../core/branding.js";
const BLOCKLIST_TTL = 5 * 60 * 1000;
const USER_TTL = 5 * 60 * 1000;
const GROUP_META_TTL = 2 * 60 * 1000;
const GROUP_DB_TTL = 10 * 60 * 1000;
const SWEEP_INTERVAL = 5 * 60 * 1000;
const MAX_USER_CACHE = 500;
const MAX_GROUP_CACHE = 300;
export class MessageContextBuilder {
    static sweep() {
        const now = Date.now();
        for (const [k, v] of MessageContextBuilder.userCache)
            if (now >= v.expiresAt)
                MessageContextBuilder.userCache.delete(k);
        for (const [k, v] of MessageContextBuilder.groupMetaCache)
            if (now >= v.expiresAt)
                MessageContextBuilder.groupMetaCache.delete(k);
        for (const [k, v] of MessageContextBuilder.groupDbCache)
            if (now >= v.expiresAt)
                MessageContextBuilder.groupDbCache.delete(k);
    }
    static prune(cache, max) {
        if (cache.size > max) {
            const firstKey = cache.keys().next().value;
            if (firstKey !== undefined)
                cache.delete(firstKey);
        }
    }
    static invalidateUser(sender) {
        MessageContextBuilder.userCache.delete(sender);
    }
    static invalidateGroup(jid) {
        MessageContextBuilder.groupMetaCache.delete(jid);
        MessageContextBuilder.groupDbCache.delete(jid);
    }
    static invalidateBlockList() {
        MessageContextBuilder.blockListCache = null;
    }
    static getCachedGroupMeta(jid) {
        const entry = MessageContextBuilder.groupMetaCache.get(jid);
        return (entry && Date.now() < entry.expiresAt) ? entry.value : undefined;
    }
    static setCachedGroupMeta(jid, meta) {
        MessageContextBuilder.prune(MessageContextBuilder.groupMetaCache, MAX_GROUP_CACHE);
        MessageContextBuilder.groupMetaCache.set(jid, {
            value: meta,
            expiresAt: Date.now() + GROUP_META_TTL,
        });
        indexGroupMetaForLidResolution(meta);
    }
    static async getBlockList(Chisato) {
        const now = Date.now();
        const cache = MessageContextBuilder.blockListCache;
        if (cache && now < cache.expiresAt)
            return cache.value;
        try {
            const list = await Chisato.fetchBlocklist();
            MessageContextBuilder.blockListCache = { value: list, expiresAt: now + BLOCKLIST_TTL };
            return list;
        }
        catch {
            return cache?.value ?? [];
        }
    }
    static async getBotNumber(Chisato) {
        if (MessageContextBuilder.botNumberCache)
            return MessageContextBuilder.botNumberCache;
        const num = await Chisato.decodeJid(Chisato.user.id);
        MessageContextBuilder.botNumberCache = num;
        return num;
    }
    static async getUserMetadata(User, Chisato, sender, pushName) {
        const now = Date.now();
        const cached = MessageContextBuilder.userCache.get(sender);
        if (cached && now < cached.expiresAt)
            return cached.value;
        const data = (await User.get(sender)) ?? (await User.upsert(Chisato, sender, pushName));
        MessageContextBuilder.prune(MessageContextBuilder.userCache, MAX_USER_CACHE);
        MessageContextBuilder.userCache.set(sender, { value: data, expiresAt: now + USER_TTL });
        return data;
    }
    static async getGroupMetadata(Chisato, from) {
        const now = Date.now();
        const cached = MessageContextBuilder.groupMetaCache.get(from);
        if (cached && now < cached.expiresAt)
            return cached.value;
        try {
            const meta = await Chisato.groupMetadata(from);
            if (meta) {
                MessageContextBuilder.prune(MessageContextBuilder.groupMetaCache, MAX_GROUP_CACHE);
                MessageContextBuilder.groupMetaCache.set(from, { value: meta, expiresAt: now + GROUP_META_TTL });
                indexGroupMetaForLidResolution(meta);
            }
            return meta;
        }
        catch {
            return null;
        }
    }
    static async getGroupDb(Group, Chisato, from) {
        const now = Date.now();
        const cached = MessageContextBuilder.groupDbCache.get(from);
        if (cached && now < cached.expiresAt)
            return cached.value;
        const data = await Group.get(from);
        const result = data ?? (await Group.upsert(Chisato, from));
        if (result) {
            MessageContextBuilder.prune(MessageContextBuilder.groupDbCache, MAX_GROUP_CACHE);
            MessageContextBuilder.groupDbCache.set(from, { value: result, expiresAt: now + GROUP_DB_TTL });
        }
        return result;
    }
    static async build(Chisato, message, config, database) {
        try {
            const { Group, User } = database;
            if (message.type === "interactiveMessage" ||
                message.type === "viewOnceMessage" ||
                message.type === "viewOnceMessageV2") {
                return null;
            }
            const body = message.body;
            const from = message.from;
            const sender = message.sender;
            const pushName = message.pushName;
            const type = message.type;
            const args = message.args;
            const arg = message.arg;
            const query = message.query;
            const isGroup = message.isGroup;
            const fromMe = message.fromMe;
            const botLid = Chisato.user.lid;
            const botName = BOT.name;
            const prefix = body && /^[°•π÷×¶∆£¢€¥®™+✓/_=|~!?#$%^&.©^]/gi.test(body)
                ? body.match(/^[°•π÷×¶∆£¢€¥®™+✓/_=|~!?#$%^&.©^]/gi)[0]
                : config.prefix;
            const isCmd = body ? body.startsWith(prefix) : false;
            const cmd = isCmd && body
                ? body.replace(prefix, "").split(/ +/).shift()?.toLowerCase()
                : undefined;
            const [botNumber, blockList, userMetadata] = await Promise.all([
                MessageContextBuilder.getBotNumber(Chisato),
                MessageContextBuilder.getBlockList(Chisato),
                MessageContextBuilder.getUserMetadata(User, Chisato, sender, pushName),
            ]);
            let groupMetadata = undefined;
            let groupSettingData = undefined;
            let groupName = undefined;
            let groupDescription = undefined;
            let groupParticipants = undefined;
            let groupAdmins = undefined;
            if (isGroup) {
                const [waMeta, dbGroup] = await Promise.all([
                    MessageContextBuilder.getGroupMetadata(Chisato, from),
                    MessageContextBuilder.getGroupDb(Group, Chisato, from),
                ]);
                groupMetadata = waMeta || dbGroup;
                if (groupMetadata) {
                    groupSettingData = dbGroup?.settings ?? dbGroup;
                    groupName = groupMetadata.subject;
                    groupDescription = groupMetadata.desc;
                    groupParticipants = groupMetadata.participants;
                    groupAdmins = groupMetadata.participants?.filter((v) => v.admin !== null);
                }
            }
            const botNumberClean = botNumber;
            const isOwner = fromMe ||
                sender === botNumber ||
                [...config.ownerNumber, botNumberClean].includes(sender.split("@")[0]);
            const isTeam = fromMe ||
                sender === botNumber ||
                [...config.teamNumber, ...config.ownerNumber, botNumberClean].includes(sender.split("@")[0]);
            const isGroupAdmin = isGroup && !!groupAdmins?.find((v) => v.phoneNumber === sender);
            const isGroupOwner = isGroup && !!groupAdmins?.find((v) => v.phoneNumber === sender && v.admin === "superadmin");
            const isBotAdmin = isGroup && !!groupAdmins?.find((v) => v.phoneNumber === botNumber);
            const isBlock = blockList.includes(sender);
            const isBanned = isGroup && groupSettingData?.banned?.includes(sender);
            const isMute = isGroup && (groupSettingData?.mute ?? false);
            const isLimit = userMetadata?.limit === 0;
            const isPremium = userMetadata?.role === "premium";
            return {
                body,
                from,
                sender,
                pushName,
                type,
                args,
                arg,
                query,
                isGroup,
                fromMe,
                botNumber,
                botName,
                prefix,
                isOwner,
                isTeam,
                isGroupAdmin,
                isGroupOwner,
                isBotAdmin,
                isBlock,
                isBanned,
                isMute,
                isLimit,
                isPremium,
                groupName,
                groupDescription,
                groupParticipants,
                groupAdmins,
                groupMetadata,
                groupSettingData,
                userMetadata,
                blockList,
                isCmd,
                cmd: cmd || undefined,
            };
        }
        catch (error) {
            console.error("Error building message context:", error);
            return null;
        }
    }
}
MessageContextBuilder.blockListCache = null;
MessageContextBuilder.botNumberCache = null;
MessageContextBuilder.userCache = new Map();
MessageContextBuilder.groupMetaCache = new Map();
MessageContextBuilder.groupDbCache = new Map();
setInterval(() => MessageContextBuilder.sweep(), SWEEP_INTERVAL).unref();
