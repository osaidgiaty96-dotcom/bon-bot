import { logger } from "../../../core/logger/index.js";
import { Group as GroupDatabase } from "../../../libs/database/index.js";
import { resolveToPnJid } from "../../../utils/jid-resolver.js";
import { antiDeleteCache } from "./anti-delete.cache.js";
import moment from "moment-timezone";
const SETTINGS_TTL = 5 * 60 * 1000;
export class AntiDeleteHandler {
    constructor() {
        this.Database = {
            Group: new GroupDatabase(),
        };
        this.settingsCache = new Map();
        this.recentlyHandled = new Set();
    }
    async getGroupAntiDeleteStatus(from) {
        const now = Date.now();
        const cached = this.settingsCache.get(from);
        if (cached && now < cached.expiresAt)
            return !!cached.value;
        try {
            const settings = await this.Database.Group.getSettings(from);
            const status = !!settings?.antidelete;
            this.settingsCache.set(from, { value: status, expiresAt: now + SETTINGS_TTL });
            return status;
        }
        catch {
            return false;
        }
    }
    invalidate(from) {
        this.settingsCache.delete(from);
    }
    async handle(Chisato, evt) {
        try {
            const originalKey = evt.key;
            const originalId = originalKey?.id;
            if (!originalId)
                return;
            if (this.recentlyHandled.has(originalId))
                return;
            this.recentlyHandled.add(originalId);
            if (this.recentlyHandled.size > 1000) {
                const first = this.recentlyHandled.values().next().value;
                if (first !== undefined)
                    this.recentlyHandled.delete(first);
            }
            const chatJid = originalKey.remoteJid;
            if (!chatJid)
                return;
            const isGroup = chatJid.endsWith("@g.us");
            if (!isGroup)
                return;
            if (chatJid === "status@broadcast")
                return;
            const enabled = await this.getGroupAntiDeleteStatus(chatJid);
            if (!enabled)
                return;
            const cached = antiDeleteCache.get(originalId);
            if (!cached?.message) {
                logger.info(`Anti-delete: revoke detected in ${chatJid} but original message ${originalId} not in cache`);
                return;
            }
            if (cached.key?.fromMe) {
                antiDeleteCache.delete(originalId);
                return;
            }
            const revokeKey = evt.update?.key;
            const senderJid = cached.key?.participant || cached.key?.remoteJid || "";
            const deleterJid = revokeKey?.participant ||
                (revokeKey?.fromMe ? "" : revokeKey?.remoteJid || senderJid);
            const senderPn = senderJid ? await resolveToPnJid(Chisato, senderJid) : "";
            const deleterPn = deleterJid ? await resolveToPnJid(Chisato, deleterJid) : senderPn;
            const senderNum = senderPn.split("@")[0];
            const deleterNum = deleterPn.split("@")[0];
            const pushName = cached.pushName || "Unknown";
            const time = moment().format("HH:mm:ss DD/MM");
            const mentions = [senderPn, deleterPn].filter(Boolean);
            let header = `*「 ANTI-DELETE 」*\n\n` +
                `🗑 *Deleted message recovered*\n` +
                `• *Sender* : @${senderNum} (${pushName})\n`;
            if (deleterNum && deleterNum !== senderNum) {
                header += `• *Deleted by* : @${deleterNum}\n`;
            }
            header += `• *Time* : ${time}`;
            try {
                await Chisato.sendText(chatJid, header, undefined, {
                    mentions,
                });
            }
            catch (err) {
                logger.error(`Anti-delete: failed to send header in ${chatJid} — ${err instanceof Error ? err.message : String(err)}`);
            }
            try {
                await Chisato.sendMessage(chatJid, {
                    forward: cached,
                });
            }
            catch (err) {
                logger.error(`Anti-delete: failed to forward original message in ${chatJid} — ${err instanceof Error ? err.message : String(err)}`);
            }
            antiDeleteCache.delete(originalId);
            logger.info(`${time} | Anti-delete: recovered message ${originalId} in ${chatJid} (sender: ${pushName})`);
        }
        catch (error) {
            logger.error(`Anti-delete handler error: ${error instanceof Error ? error.message : String(error)}`);
        }
    }
}
