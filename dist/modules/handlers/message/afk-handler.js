import * as Libs from "../../../libs/index.js";
import { MessageContextBuilder } from "./message-context.builder.js";
export class AfkHandler {
    static async handle(Chisato, context, message, Database) {
        if (message.fromMe)
            return;
        if (context.userMetadata?.afk?.status && context.isGroup) {
            await this.handleUserReturn(Chisato, context, message, Database);
            return;
        }
        if (message.mentions &&
            message.mentions.length > 0 &&
            context.isGroup) {
            await this.handleAfkMentions(Chisato, context, message, Database);
        }
        if (message.quoted && context.isGroup) {
            await this.handleAfkQuoted(Chisato, context, message, Database);
        }
    }
    static async handleUserReturn(Chisato, context, message, Database) {
        const afkData = context.userMetadata?.afk;
        const since = afkData?.since && Libs.getRemaining(afkData.since);
        await Chisato.sendMessage(context.from, {
            text: `*「 AFK 」*\n\n@${context.sender.split("@")[0]} has been back from AFK since ${since}`,
            mentions: [context.sender],
        }, { quoted: message });
        await Database.User.update(context.sender, {
            afk: { status: false, reason: null, since: 0 },
        });
        MessageContextBuilder.invalidateUser(context.sender);
    }
    static async handleAfkMentions(Chisato, context, message, Database) {
        const mentions = message.mentions.filter(m => m !== context.botNumber);
        if (mentions.length === 0)
            return;
        const afkUsers = await Promise.all(mentions.map(m => Database.User.get(m)));
        for (let i = 0; i < mentions.length; i++) {
            const mention = mentions[i];
            const afkData = afkUsers[i]?.afk;
            if (afkData?.status) {
                const since = afkData?.since && Libs.getRemaining(afkData.since);
                const reason = afkData?.reason || "No reason";
                await Chisato.sendMessage(context.from, {
                    text: `*「 AFK 」*\n\n@${mention.split("@")[0]} is AFK\nSince : ${since}\nReason : ${reason}`,
                    mentions: [mention],
                }, { quoted: message });
                break;
            }
        }
    }
    static async handleAfkQuoted(Chisato, context, message, Database) {
        if (!message.quoted?.sender)
            return;
        const afkUser = await Database.User.get(message.quoted.sender);
        const afkData = afkUser?.afk;
        if (afkData?.status) {
            const since = afkData?.since && Libs.getRemaining(afkData.since);
            const reason = afkData?.reason || "No reason";
            await Chisato.sendMessage(context.from, {
                text: `*「 AFK 」*\n\n@${message.quoted.sender.split("@")[0]} is AFK\nSince : ${since}\nReason : ${reason}`,
                mentions: [message.quoted.sender],
            }, { quoted: message });
        }
    }
}
