import { commands } from "../../../libs/index.js";
const adminPanelSessions = new Map();
import { anonChatSessions, isInSession, } from "../../../libs/anonymous-chat/index.js";
const lastAdminPanelCall = new Map();
export class SessionHandler {
    static async handle(Chisato, message, context) {
        if (!message.fromMe && !message.isGroup && !context?.cmd) {
            const sender = context?.sender;
            if (sender && isInSession(sender)) {
                const partner = anonChatSessions.get(sender);
                if (partner) {
                    await SessionHandler.forwardAnonMessage(Chisato, message, partner);
                    return true;
                }
            }
        }
        if (!context.isOwner || !message.body || message.fromMe) {
            return false;
        }
        const sender = context.sender;
        const hasSession = adminPanelSessions.has(sender);
        const lastCallTime = lastAdminPanelCall.get(sender);
        const now = Date.now();
        const isRecentCall = lastCallTime && (now - lastCallTime < 5 * 60 * 1000);
        const isMenuChoice = /^[1-5]$/.test(message.body.trim());
        if (!hasSession && !(isRecentCall && isMenuChoice)) {
            return false;
        }
        const adminPanel = commands.get("adminpanel");
        if (!adminPanel) {
            return false;
        }
        try {
            await adminPanel.run({
                Chisato,
                prefix: context.prefix,
                command: adminPanel,
                args: message.body.trim().split(/\s+/),
                from: message.from,
                message: message,
                sender: sender,
                isGroup: context.isGroup,
                isOwner: context.isOwner,
                groupMetadata: context.groupMetadata,
                groupAdmins: context.groupAdmins,
                userMetadata: context.userMetadata,
            });
            return true;
        }
        catch (error) {
            console.error("Session handler error:", error);
            return false;
        }
    }
    static trackAdminPanelCall(sender) {
        lastAdminPanelCall.set(sender, Date.now());
        const now = Date.now();
        for (const [key, time] of lastAdminPanelCall.entries()) {
            if (now - time > 5 * 60 * 1000) {
                lastAdminPanelCall.delete(key);
            }
        }
    }
    static async forwardAnonMessage(Chisato, message, partnerJid) {
        const type = message.type;
        try {
            if (type === "conversation" || type === "extendedTextMessage") {
                if (message.body) {
                    await Chisato.sendText(partnerJid, message.body);
                }
                return;
            }
            const mediaTypes = [
                "imageMessage",
                "videoMessage",
                "audioMessage",
                "stickerMessage",
                "documentMessage",
            ];
            if (!mediaTypes.includes(type))
                return;
            const buffer = await Chisato.downloadMediaMessage(message);
            const msgContent = message.message?.[type];
            const caption = msgContent?.caption ?? "";
            const mimetype = msgContent?.mimetype ?? "";
            switch (type) {
                case "imageMessage":
                    await Chisato.sendImage(partnerJid, buffer, caption || undefined);
                    break;
                case "videoMessage":
                    await Chisato.sendVideo(partnerJid, buffer, false, caption || undefined);
                    break;
                case "audioMessage": {
                    const ptt = !!msgContent?.ptt;
                    await Chisato.sendAudio(partnerJid, buffer, ptt, mimetype || "audio/mp4");
                    break;
                }
                case "stickerMessage":
                    await Chisato.sendMessage(partnerJid, { sticker: buffer });
                    break;
                case "documentMessage":
                    await Chisato.sendMessage(partnerJid, {
                        document: buffer,
                        mimetype: mimetype || "application/octet-stream",
                        fileName: msgContent?.fileName || "file",
                        caption: caption || undefined,
                    });
                    break;
            }
        }
        catch {
        }
    }
}
