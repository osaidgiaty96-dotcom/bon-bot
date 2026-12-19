export class MessageSerializationHelper {
    static getMessageType(message) {
        if (!message?.message)
            return undefined;
        const msgKeys = Object.keys(message.message);
        const cacheKey = msgKeys.join(",");
        if (this.typeCache.has(cacheKey)) {
            return this.typeCache.get(cacheKey);
        }
        const type = msgKeys.find((type) => ![
            "senderKeyDistributionMessage",
            "messageContextInfo",
            "documentWithCaptionMessage",
        ].includes(type));
        if (type) {
            this.typeCache.set(cacheKey, type);
        }
        return type;
    }
    static getMessageBody(message, type) {
        if (!message?.message || !type)
            return undefined;
        if (this.bodyCache.has(message)) {
            return this.bodyCache.get(message);
        }
        const msgContent = message.message[type];
        if (!msgContent)
            return undefined;
        let body;
        if (type === "conversation") {
            body = msgContent;
        }
        else if (type === "extendedTextMessage") {
            body = msgContent.text;
        }
        else if (type === "imageMessage" || type === "videoMessage") {
            body = msgContent.caption;
        }
        else if (type === "documentWithCaptionMessage") {
            body = msgContent.message?.documentMessage?.caption;
        }
        else if (type === "templateButtonReplyMessage") {
            body = msgContent.selectedId;
        }
        else if (type === "buttonsResponseMessage") {
            body = msgContent.selectedButtonId;
        }
        else if (type === "listResponseMessage") {
            body = msgContent.singleSelectReply?.selectedRowId;
        }
        if (body) {
            this.bodyCache.set(message, body);
        }
        return body;
    }
    static isGroupMessage(jid) {
        return jid?.endsWith("@g.us") ?? false;
    }
    static isFromMe(key) {
        return key?.fromMe ?? false;
    }
    static getSender(message, Chisato) {
        if (!message?.key)
            return undefined;
        if (message.key.fromMe) {
            return Chisato?.user?.id
                ? this.decodeJid(Chisato.user.id, Chisato)
                : undefined;
        }
        if (this.isGroupMessage(message.key.remoteJid)) {
            return message.key.participant
                ? this.decodeJid(message.key.participant, Chisato)
                : undefined;
        }
        return message.key.remoteJid
            ? this.decodeJid(message.key.remoteJid, Chisato)
            : undefined;
    }
    static decodeJid(jid, Chisato) {
        if (!jid || typeof jid !== "string")
            return jid;
        if (/:\d+@/gi.test(jid)) {
            const decode = Chisato?.jidDecode?.(jid);
            return ((decode?.user &&
                decode?.server &&
                decode.user + "@" + decode.server) ||
                jid);
        }
        return jid;
    }
    static clearCaches() {
        this.typeCache.clear();
    }
    static getCacheStats() {
        return {
            typeCacheSize: this.typeCache.size,
        };
    }
}
MessageSerializationHelper.typeCache = new Map();
MessageSerializationHelper.bodyCache = new WeakMap();
