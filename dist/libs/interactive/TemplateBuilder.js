import fileType from "file-type";
const { fromBuffer } = fileType;
let baileysModule = null;
async function getBaileys() {
    if (!baileysModule) {
        const dynamicImport = new Function('specifier', 'return import(specifier)');
        const m = await dynamicImport("baileys");
        baileysModule = (typeof m.makeWASocket === 'function') ? m : (m.default ?? m);
    }
    return baileysModule;
}
class InteractiveButtons {
    constructor() {
        this.button = {
            copy(data) {
                return {
                    name: "cta_copy",
                    buttonParamsJson: JSON.stringify({
                        display_text: data.display,
                        copy_code: data.code,
                    }),
                };
            },
            reply(data) {
                return {
                    name: "quick_reply",
                    buttonParamsJson: JSON.stringify({
                        display_text: data.display,
                        id: data.id,
                    }),
                };
            },
            url(data) {
                return {
                    name: "cta_url",
                    buttonParamsJson: JSON.stringify({
                        display_text: data.display,
                        url: data.url,
                        merchant_url: data.url,
                    }),
                };
            },
            list(data) {
                return {
                    name: "single_select",
                    buttonParamsJson: JSON.stringify({
                        title: data.display,
                        sections: data.sections,
                    }),
                };
            },
            call(data) {
                return {
                    name: "cta_call",
                    buttonParamsJson: JSON.stringify({
                        display_text: data.display,
                        id: data.id,
                    }),
                };
            },
            reminder(data) {
                return {
                    name: "cta_reminder",
                    buttonParamsJson: JSON.stringify({
                        display_text: data.display,
                        id: data.id,
                    }),
                };
            },
            cancel(data) {
                return {
                    name: "cta_cancel_reminder",
                    buttonParamsJson: JSON.stringify({
                        display_text: data.display,
                        id: data.id,
                    }),
                };
            },
            address(data) {
                return {
                    name: "address_message",
                    buttonParamsJson: JSON.stringify({
                        display_text: data.display,
                        id: data.id,
                    }),
                };
            },
            location(data) {
                return {
                    name: "send_location",
                    buttonParamsJson: JSON.stringify({
                        display_text: data.display,
                    }),
                };
            },
            webview(data) {
                return {
                    name: "open_webview",
                    buttonParamsJson: JSON.stringify({
                        title: data.title,
                        link: {
                            in_app_webview: data.inApp,
                            url: data.url,
                        },
                    }),
                };
            },
        };
    }
}
export class Carousel extends InteractiveButtons {
    constructor(client) {
        super();
        this._media = null;
        this._cards = [];
        this.client = client;
        this._buildParams = {
            message: {
                messageContextInfo: {
                    deviceListMetadata: {},
                    deviceListMetadataVersion: 2,
                },
                interactiveMessage: {
                    body: { text: "" },
                    footer: { text: "" },
                    header: { title: "" },
                    carouselMessage: { cards: [] },
                },
            },
        };
    }
    async render() {
        const baileys = await getBaileys();
        const { generateWAMessageFromContent } = baileys;
        this._cards = await Promise.all(this._cards);
        const media = !this._media
            ? { hasMediaAttachment: false }
            : await this.prepareMessage(this._media);
        this._buildParams.message.interactiveMessage.carouselMessage.cards =
            this._cards;
        this._buildParams.message.interactiveMessage.header = {
            ...this._buildParams.message.interactiveMessage.header,
            ...media,
        };
        return generateWAMessageFromContent("0@s.whatsapp.net", { viewOnceMessage: this._buildParams }, {
            userJid: "0@s.whatsapp.net",
        });
    }
    mainBody(text) {
        this._buildParams.message.interactiveMessage.body.text = text;
        return this;
    }
    mainFooter(text) {
        this._buildParams.message.interactiveMessage.footer.text = text;
        return this;
    }
    mainHeader(text, media) {
        this._buildParams.message.interactiveMessage.header.text = text;
        this._media = media;
        return this;
    }
    async getMessageType(media) {
        const fileType = await fromBuffer(media);
        const mime = fileType?.mime || "";
        const messageType = mime.includes("gif") || mime.includes("video")
            ? "videoMessage"
            : "imageMessage";
        return { mime, messageType };
    }
    async prepareGif(media, messageType) {
        const content = {
            gifPlayback: true,
        };
        if (messageType === "videoMessage") {
            content.video = media;
        }
        else {
            content.image = media;
        }
        const message = await this.client.sendMessage("0@s.whatsapp.net", content);
        return message;
    }
    async prepareMessage(media) {
        if (media) {
            const buffer = typeof media === "string"
                ? Buffer.from(media, "base64")
                : media;
            const { messageType } = await this.getMessageType(buffer);
            if (messageType === "videoMessage") {
                const preparedMedia = await this.prepareGif(buffer, messageType);
                return {
                    [messageType]: preparedMedia.message?.[messageType],
                    hasMediaAttachment: true,
                };
            }
            else {
                const preparedMedia = await this.client.sendMessage("0@s.whatsapp.net", { image: buffer });
                return {
                    [messageType]: preparedMedia.message?.[messageType],
                    hasMediaAttachment: true,
                };
            }
        }
        return { hasMediaAttachment: false };
    }
    cards(cards) {
        this._cards = cards.map(async ({ body, footer, title, header, buttons }) => {
            let attachment;
            if (header && Buffer.isBuffer(header) && header.length > 0) {
                attachment = await this.prepareMessage(header);
            }
            else {
                attachment = { hasMediaAttachment: false };
            }
            return {
                body: { text: body || "" },
                footer: { text: footer || "" },
                header: { title: title || "", ...attachment },
                nativeFlowMessage: {
                    buttons,
                    messageParamsJson: "",
                },
            };
        });
        return this;
    }
}
export class Native extends InteractiveButtons {
    constructor(client) {
        super();
        this._media = null;
        this._buttons = [];
        this.client = client;
        this._buildParams = {
            message: {
                messageContextInfo: {
                    deviceListMetadata: {},
                    deviceListMetadataVersion: 2,
                },
                interactiveMessage: {
                    body: { text: "" },
                    footer: { text: "" },
                    header: { title: "" },
                    nativeFlowMessage: {
                        buttons: [],
                        messageParamsJson: "",
                    },
                },
            },
        };
    }
    mainBody(text) {
        this._buildParams.message.interactiveMessage.body.text = text;
        return this;
    }
    mainFooter(text) {
        this._buildParams.message.interactiveMessage.footer.text = text;
        return this;
    }
    mainHeader(text, media) {
        this._buildParams.message.interactiveMessage.header.title = text;
        this._media = media;
        return this;
    }
    async render() {
        const baileys = await getBaileys();
        const { generateWAMessageFromContent } = baileys;
        const media = !this._media
            ? { hasMediaAttachment: false }
            : await this.prepareMessage(this._media);
        this._buildParams.message.interactiveMessage.header = {
            ...this._buildParams.message.interactiveMessage.header,
            ...media,
        };
        this._buildParams.message.interactiveMessage.nativeFlowMessage.buttons =
            this._buttons;
        return generateWAMessageFromContent("0@s.whatsapp.net", { viewOnceMessage: this._buildParams }, {
            userJid: "0@s.whatsapp.net",
        });
    }
    buttons(...buttons) {
        this._buttons = buttons;
        return this;
    }
    async getMessageType(media) {
        const fileType = await fromBuffer(media);
        const mime = fileType?.mime || "";
        const messageType = mime.includes("gif") || mime.includes("video")
            ? "videoMessage"
            : "imageMessage";
        return { mime, messageType };
    }
    async prepareGif(media, messageType) {
        const content = {
            gifPlayback: true,
        };
        if (messageType === "videoMessage") {
            content.video = media;
        }
        else {
            content.image = media;
        }
        const message = await this.client.sendMessage("0@s.whatsapp.net", content);
        return message;
    }
    async prepareMessage(media) {
        if (media) {
            const buffer = typeof media === "string"
                ? Buffer.from(media, "base64")
                : media;
            const { messageType } = await this.getMessageType(buffer);
            if (messageType === "videoMessage") {
                const preparedMedia = await this.prepareGif(buffer, messageType);
                return {
                    [messageType]: preparedMedia.message?.[messageType],
                    hasMediaAttachment: true,
                };
            }
            else {
                const preparedMedia = await this.client.sendMessage("0@s.whatsapp.net", { image: buffer });
                return {
                    [messageType]: preparedMedia.message?.[messageType],
                    hasMediaAttachment: true,
                };
            }
        }
        return { hasMediaAttachment: false };
    }
}
export class TemplateBuilder {
}
TemplateBuilder.Carousel = Carousel;
TemplateBuilder.Native = Native;
