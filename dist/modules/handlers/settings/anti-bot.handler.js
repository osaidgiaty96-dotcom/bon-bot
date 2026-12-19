import { logger } from "../../../core/logger/index.js";
import { Group as GroupDatabase } from "../../../libs/database/index.js";
const BOT_ONLY_TYPES = new Set([
    "buttonsMessage",
    "buttonsResponseMessage",
    "listMessage",
    "listResponseMessage",
    "templateMessage",
    "templateButtonReplyMessage",
    "interactiveMessage",
    "interactiveResponseMessage",
    "highlyStructuredMessage",
    "hsm",
    "groupInviteMessage",
    "productMessage",
    "orderMessage",
    "invoiceMessage",
    "requestPaymentMessage",
    "sendPaymentMessage",
    "declinePaymentRequestMessage",
    "cancelPaymentRequestMessage",
    "liveLocationMessage",
    "pollCreationMessage",
]);
const SETTINGS_TTL = 5 * 60 * 1000;
export class AntiBotMessageHandler {
    constructor() {
        this.Database = {
            Group: new GroupDatabase(),
        };
        this.settingsCache = new Map();
    }
    async getGroupSettings(from) {
        const now = Date.now();
        const cached = this.settingsCache.get(from);
        if (cached && now < cached.expiresAt)
            return cached.value;
        const data = await this.Database.Group.getSettings(from);
        if (data)
            this.settingsCache.set(from, { value: data, expiresAt: now + SETTINGS_TTL });
        return data;
    }
    async handle(Chisato, message, isOwner, isGroupAdmin) {
        if (!message.isGroup)
            return;
        if (isOwner || isGroupAdmin)
            return;
        if (message.fromMe)
            return;
        const { from, sender, pushName, type } = message;
        const groupData = await this.getGroupSettings(from);
        if (!groupData?.antibot)
            return;
        if (!BOT_ONLY_TYPES.has(type))
            return;
        let groupMetadata;
        try {
            groupMetadata = await Chisato.groupMetadata(from);
        }
        catch {
            return;
        }
        const botNumber = await Chisato.decodeJid(Chisato.user?.id);
        const isBotAdmin = groupMetadata.participants
            ?.filter((v) => v.admin !== null && v.admin !== undefined)
            ?.map((v) => v.id) ?? [];
        if (!isBotAdmin.includes(botNumber)) {
            logger.info(`Anti-bot (message): skipped — bot is not admin in ${from}`);
            return;
        }
        try {
            await Chisato.sendMessage(from, {
                delete: message.key,
            });
        }
        catch {
        }
        try {
            await Chisato.groupParticipantsUpdate(from, [sender], "remove");
            const caption = `*「 ANTI-BOT 」*\n\n` +
                `🤖 @${sender.split("@")[0]} was kicked for sending bot-type messages.\n` +
                `📨 Message type: \`${type}\`\n\n` +
                `_Anti-bot is active in this group._`;
            await Chisato.sendText(from, caption, null, {
                mentions: [sender],
            });
            logger.info(`Anti-bot (message): kicked ${sender} (${pushName}) from ${from} — type: ${type}`);
        }
        catch (err) {
            logger.error(`Anti-bot (message): failed to kick ${sender} — ${err instanceof Error ? err.message : String(err)}`);
        }
    }
}
