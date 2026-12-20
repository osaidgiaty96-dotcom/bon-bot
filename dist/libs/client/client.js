console.clear();
import { delay, } from "baileys";
import boomPkg from "@hapi/boom";
const { Boom } = boomPkg;
import { Cron } from "croner";
import fs from "fs";
import clc from "cli-color";
import cfonts from "cfonts";
import EventEmitter from "events";
import moment from "moment-timezone";
import Pino from "pino";
import path from "path";
import { parsePhoneNumber } from "awesome-phonenumber";
import qrcode from "qrcode-terminal";
import { fileURLToPath, pathToFileURL } from "url";
import { commands, aliasIndex } from "./commands.js";
import { configService } from "../../core/config/config.service.js";
import { Database, Validators } from "../index.js";
import { useMultiAuthState, useSingleAuthState } from "../../auth/index.js";
import fileType from "file-type";
const { fromBuffer } = fileType;
import { StickerGenerator } from "../../utils/converter/sticker.js";
import { sendSoundSticker } from "../../utils/converter/sound-sticker.js";
import "../../shared/extensions/string.extensions.js";
import { logger } from "../../core/logger/index.js";
import { User as UserDatabase, Group as GroupDatabase } from "../database/index.js";
import { MessageContextBuilder } from "../../modules/handlers/message/message-context.builder.js";
import { BOT } from "../../core/branding.js";
import { pairingPolicy } from "./pairing-policy.js";
let tryConnect = 0;
const RECONNECT_BASE_DELAY_MS = 2000;
const RECONNECT_MAX_DELAY_MS = 60000;
let baileysModule = null;
async function getBaileys() {
    if (!baileysModule) {
        const dynamicImport = new Function('specifier', 'return import(specifier)');
        const m = await dynamicImport("baileys");
        baileysModule = (typeof m.makeWASocket === 'function') ? m : (m.default ?? m);
    }
    return baileysModule;
}
export class Client extends EventEmitter {
    get config() { return configService.getConfig(); }
    constructor(socketConfig) {
        super();
        this.logger = logger;
        this.reconnectTimer = null;
        this.readyAt = 0;
        this.downloadMediaMessage = async (m) => {
            const baileys = await getBaileys();
            const { downloadContentFromMessage, toBuffer } = baileys;
            const mime = m.message[m.type].mimetype || "";
            const messageType = mime.split("/")[0];
            const stream = await downloadContentFromMessage(m.message[m.type], messageType);
            return await toBuffer(stream);
        };
        this.downloadAndSaveMediaMessage = async (m, folder, attachExtension = true) => {
            const baileys = await getBaileys();
            const { downloadContentFromMessage, toBuffer } = baileys;
            const mime = m.message[m.type].mimetype || "";
            const messageType = mime.split("/")[0];
            const pathfile = folder + `/${m.sender.split("@")[0]}_${Date.now()}`;
            const stream = await downloadContentFromMessage(m.message[m.type], messageType);
            let buffer = await toBuffer(stream);
            const type = await fromBuffer(buffer);
            const filePath = attachExtension
                ? pathfile + "." + (type?.ext || "bin")
                : pathfile;
            fs.writeFileSync(filePath, buffer);
            buffer = null;
            return filePath;
        };
        this.sendMediaAsSticker = async (jid, options, buffer, type, isVideo, quoted) => {
            try {
                if (isVideo && options.withAudio) {
                    const { sticker, audio } = await StickerGenerator.createVideoSticker(buffer, type, 50, options.pack, options.author, true);
                    if (audio)
                        return await sendSoundSticker(this, jid, sticker, audio, quoted);
                    return await this.sendMessage(jid, { sticker, isAnimated: true }, { quoted });
                }
                const stickerBuffer = await StickerGenerator.createSticker(buffer, {
                    type: type || "default",
                    pack: options.pack,
                    author: options.author,
                    quality: 50,
                    isVideo
                });
                return this.sendMessage(jid, {
                    sticker: stickerBuffer,
                    isAnimated: Boolean(isVideo)
                }, {
                    quoted
                });
            }
            catch (error) {
                throw new Error(`Failed to send sticker: ${error instanceof Error ? error.message : 'Unknown error'}`);
            }
        };
        this.decodeJid = async (jid) => {
            if (!jid)
                return "";
            if (/:\d+@/gi.test(jid)) {
                const baileys = await getBaileys();
                const { jidDecode } = baileys;
                const decode = jidDecode(jid) || {};
                return ((decode.user &&
                    decode.server &&
                    decode.user + "@" + decode.server) ||
                    jid).trim();
            }
            else
                return jid.trim();
        };
        this.sendRichHtml = (jid, { title, html, id = "rich-html" }) => {
            const responseId = `${id}-${Date.now()}`;
            const payload = {
                response_id: responseId,
                sections: [
                    {
                        view_model: {
                            primitive: {
                                __typename: "GenAIaeacdsnwHtmlPrimitive",
                                payload: html,
                                trusted_sources: ["testsource"],
                            },
                            __typename: "GenAISingleLayoutViewModel",
                        },
                    },
                ],
            };
            return this.relayMessage(jid, {
                messageContextInfo: {
                    deviceListMetadata: {},
                    deviceListMetadataVersion: 2,
                    botMetadata: { messageDisclaimerText: "", botResponseId: responseId },
                },
                botForwardedMessage: {
                    message: {
                        richResponseMessage: {
                            messageType: 1,
                            submessages: [{ messageType: 2, messageText: title }],
                            unifiedResponse: {
                                data: Buffer.from(JSON.stringify(payload)),
                            },
                            contextInfo: {
                                forwardingScore: 1,
                                isForwarded: true,
                                forwardedAiBotMessageInfo: { botJid: "867051314767696@bot" },
                                forwardOrigin: 4,
                            },
                        },
                    },
                },
            }, {});
        };
        this.sendText = async (jid, text, quoted, options) => {
            return this.sendMessage(jid, { text: text, ...options }, { quoted });
        };
        this.sendImage = async (jid, image, text, quoted, options) => {
            let media;
            if (typeof image === "string" && Validators.isURL(image)) {
                media = { url: image };
            }
            else if (Buffer.isBuffer(image)) {
                media = image;
            }
            else {
                media = { stream: image };
            }
            return this.sendMessage(jid, { image: media, caption: text, ...options }, { quoted });
        };
        this.sendVideo = async (jid, video, gifPlayback, text, quoted, options) => {
            let media;
            if (typeof video === "string" && Validators.isURL(video)) {
                media = { url: video };
            }
            else if (Buffer.isBuffer(video)) {
                media = video;
            }
            else {
                media = { stream: video };
            }
            return this.sendMessage(jid, {
                video: media,
                caption: text,
                gifPlayback: gifPlayback ? true : false,
                ...options,
            }, { quoted });
        };
        this.sendAudio = async (jid, audio, ptt, mimetype, quoted, options) => {
            let media;
            if (typeof audio === "string" && Validators.isURL(audio)) {
                media = { url: audio };
            }
            else if (Buffer.isBuffer(audio)) {
                media = audio;
            }
            else {
                media = { stream: audio };
            }
            return this.sendMessage(jid, {
                audio: media,
                ptt: ptt,
                mimetype: !mimetype ? "audio/mp4" : mimetype,
                ...options,
            }, { quoted });
        };
        this.sendReaction = async (jid, emoji, m) => {
            return this.sendMessage(jid, {
                react: { text: emoji, key: m },
            });
        };
        this.getName = async (jid) => {
            var id = jid.endsWith("@s.whatsapp.net")
                ? await this.decodeJid(jid)
                : (await this.decodeJid(jid)) + "@s.whatsapp.net";
            const User = new UserDatabase();
            const Group = new GroupDatabase();
            if (jid.endsWith("@g.us")) {
                const group = await Group.get(id);
                return (group?.subject ||
                    (parsePhoneNumber("+" + id.split("@")[0]).number?.international ??
                        "+" + id.split("@")[0]));
            }
            else {
                const user = await User.get(id);
                return (user?.name ||
                    (parsePhoneNumber("+" + id.split("@")[0]).number?.international ??
                        "+" + id.split("@")[0]));
            }
        };
        this.sendContact = async (jid, contacts, quoted, options) => {
            const listContact = [];
            for (let i of contacts) {
                const number = i.split("@")[0];
                const pushname = await this.getName(i);
                const awesomeNumber = parsePhoneNumber("+" + number).number?.international ?? ("+" + number);
                listContact.push({
                    displayName: pushname,
                    vcard: `BEGIN:VCARD\nVERSION:3.0\nN:${pushname}\nFN:${pushname}\nitem1.TEL;waid=${number}:${awesomeNumber}\nitem1.X-ABLabel:Mobile\nEND:VCARD`,
                });
            }
            return this.sendMessage(jid, {
                contacts: {
                    displayName: `${listContact.length} Kontak`,
                    contacts: listContact,
                },
                ...options,
            }, { quoted });
        };
        this.sendTemplateButtons = async (jid, image, caption, templateButtons, footer, quoted, options) => {
            let media;
            if (image) {
                if (typeof image === "string" && Validators.isURL(image)) {
                    media = { url: image };
                }
                else if (Buffer.isBuffer(image)) {
                    media = image;
                }
                else {
                    media = { stream: image };
                }
            }
            const content = {
                caption,
                templateButtons: templateButtons.filter((btn) => Object.keys(btn).length > 0),
                footer: footer || "",
                ...options,
            };
            if (media) {
                content.image = media;
            }
            return this.sendMessage(jid, content, {
                quoted,
            });
        };
        this.sendButton = async (jid, image, caption, footer, buttons, quoted, options) => {
            const baileys = await getBaileys();
            const { generateWAMessageFromContent } = baileys;
            let imageMessage = undefined;
            if (image) {
                let media;
                if (typeof image === "string" && Validators.isURL(image)) {
                    media = { url: image };
                }
                else if (Buffer.isBuffer(image)) {
                    media = image;
                }
                else {
                    media = { stream: image };
                }
                const prepared = await this.sendMessage(jid, {
                    image: media,
                });
                if (prepared && prepared.message && prepared.message.imageMessage) {
                    imageMessage = prepared.message.imageMessage;
                }
            }
            const randomString = (length) => {
                const chars = "0123456789";
                let result = "";
                for (let i = 0; i < length; i++) {
                    result += chars[Math.floor(Math.random() * chars.length)];
                }
                return result;
            };
            const templateId = randomString(16);
            const hydratedButtons = buttons
                .map((btn, index) => {
                if (btn.urlButton) {
                    return {
                        urlButton: {
                            displayText: btn.urlButton.displayText,
                            url: btn.urlButton.url,
                        },
                        index,
                    };
                }
                else if (btn.callButton) {
                    return {
                        callButton: {
                            displayText: btn.callButton.displayText,
                            phoneNumber: btn.callButton.phoneNumber,
                        },
                        index,
                    };
                }
                else if (btn.quickReplyButton) {
                    return {
                        quickReplyButton: {
                            displayText: btn.quickReplyButton.displayText,
                            id: btn.quickReplyButton.id,
                        },
                        index,
                    };
                }
                return null;
            })
                .filter((btn) => btn !== null);
            const messageContent = {
                viewOnceMessage: {
                    message: {
                        templateMessage: {
                            hydratedFourRowTemplate: {
                                hydratedContentText: caption,
                                hydratedFooterText: footer,
                                templateId: templateId,
                                hydratedButtons: hydratedButtons,
                            },
                            hydratedTemplate: {
                                hydratedContentText: caption,
                                hydratedFooterText: footer,
                                templateId: templateId,
                                hydratedButtons: hydratedButtons,
                            },
                        },
                    },
                },
            };
            if (imageMessage) {
                messageContent.viewOnceMessage.message.templateMessage.hydratedFourRowTemplate.imageMessage =
                    imageMessage;
                messageContent.viewOnceMessage.message.templateMessage.hydratedTemplate.imageMessage =
                    imageMessage;
            }
            const msg = generateWAMessageFromContent(jid, messageContent, {
                userJid: this.user?.id || jid,
                quoted: quoted ? quoted.message : undefined,
                ...options,
            });
            if (!msg || !msg.key) {
                throw new Error("Failed to generate message");
            }
            await this.relayMessage(jid, msg.message, {
                messageId: msg.key.id,
            });
            return msg;
        };
        this.package = JSON.parse(fs.readFileSync("./package.json", "utf-8"));
        this.socketConfig = socketConfig;
        moment.tz.setDefault(this.config.timezone);
        this.time = moment().format("DD/MM HH:mm:ss");
        this.readcommands();
    }
    async connect() {
        if (!process.env.DATABASE_URL) {
            this.logger.error("Please set DATABASE_URL in .env file!");
            return process.exit(0);
        }
        const baileys = await getBaileys();
        const { makeWASocket, fetchLatestBaileysVersion, makeCacheableSignalKeyStore, DisconnectReason } = baileys;
        const { version, isLatest } = await fetchLatestBaileysVersion({});
        let { state, saveCreds, clearState } = (this.socketConfig?.session === "single" &&
            (await useSingleAuthState(Database))) ||
            (await useMultiAuthState(Database));
        const PAIR_FLAG = "./.pairing.json";
        let pairMarker = null;
        try { pairMarker = JSON.parse(fs.readFileSync(PAIR_FLAG, "utf-8")); } catch (e) { }
        const policy = pairingPolicy({
            creds: state.creds,
            marker: pairMarker,
            pairingNumber: process.env.PAIRING_NUMBER,
        });
        let pairPending = policy.action === "reuse-creds" || policy.action === "reuse-marker";
        if (policy.action === "reuse-creds") {
            this.logger.status("pairing", "A pairing attempt is stored in the session (number + code) — reusing it, NOT clearing the session and NOT requesting a new code.");
            if (policy.code) this.logger.status("pairing", `Pairing code already issued and still pending: ${String(policy.code).match(/.{1,4}/g)?.join("-") || policy.code}`);
        }
        else if (policy.action === "reuse-marker") {
            this.logger.status("pairing", "A pairing attempt was made moments ago — reusing the session, not requesting a new code.");
            if (policy.code) this.logger.status("pairing", `Pairing code already issued and still pending: ${String(policy.code).match(/.{1,4}/g)?.join("-") || policy.code}`);
        }
        else if (policy.action === "request-new" && policy.clear) {
            this.logger.connect("Clearing a stale unregistered session (no pending code in it) before requesting a new one...");
            await clearState();
            ({ state, saveCreds, clearState } =
                (this.socketConfig?.session === "single" &&
                    (await useSingleAuthState(Database))) ||
                    (await useMultiAuthState(Database)));
        }
        const isRegistered = state.creds.registered;
        let pairMode = false;
        let pairingPhoneNumber = "";
        if (!isRegistered) {
            if (pairPending) {
                this.logger.status("pairing", "Waiting for the pending code to be entered on the phone — not requesting a new one.");
            }
            else if (policy.action === "request-new") {
                pairMode = true;
                pairingPhoneNumber = policy.phone;
                try { fs.writeFileSync(PAIR_FLAG, JSON.stringify({ phone: pairingPhoneNumber, at: Date.now() })); } catch (e) { }
            }
            else {
                const readline = await import("readline");
                const rl = readline.createInterface({
                    input: process.stdin,
                    output: process.stdout,
                });
                const ask = (q) => new Promise((resolve) => rl.question(q, resolve));
                this.logger.info("\n┌─────────────────────────────────────┐");
                this.logger.info("│        Choose Login Method          │");
                this.logger.info("├─────────────────────────────────────┤");
                this.logger.info("│  [1] QR Code                         │");
                this.logger.info("│  [2] Pairing Code                    │");
                this.logger.info("└─────────────────────────────────────┘");
                const choice = await ask(clc.greenBright(" ► ") + "Your choice (1/2): ");
                if (choice.trim() === "2") {
                    pairMode = true;
                    const phoneInput = await ask(clc.greenBright(" ► ") + "Enter phone number with country code (e.g. 628xxx): ");
                    pairingPhoneNumber = phoneInput.replace(/[^0-9]/g, "");
                }
                rl.close();
                console.log();
            }
        }
        const Chisato = makeWASocket({
            ...this.socketConfig,
            version,
            printQRInTerminal: false,
            markOnlineOnConnect: false,
            auth: {
                creds: state.creds,
                keys: makeCacheableSignalKeyStore(state.keys, Pino({ level: "silent" }).child({ level: "silent" })),
            },
            logger: Pino({ level: "silent" }),
            cachedGroupMetadata: async (jid) => MessageContextBuilder.getCachedGroupMeta(jid),
        });
        const _requestPairingCode = Chisato.requestPairingCode;
        if (pairMode && pairingPhoneNumber && _requestPairingCode) {
            Chisato.ws.once("CB:iq,type:set,pair-device", async () => {
                await delay(5000);
                try {
                    this.logger.connect(`Requesting pairing code for +${pairingPhoneNumber}...`);
                    const code = await _requestPairingCode(pairingPhoneNumber, BOT.pairingCode);
                    const formattedCode = code?.match(/.{1,4}/g)?.join("-") || code;
                    this.logger.connect("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
                    try { fs.writeFileSync(PAIR_FLAG, JSON.stringify({ phone: pairingPhoneNumber, at: Date.now(), code })); } catch (e) { }
                    this.logger.connect(`Pairing Code : ${formattedCode}`);
                    this.logger.connect("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
                    this.logger.connect("Open WhatsApp > Linked Devices > Link with phone number");
                    this.logger.connect("Waiting for code to be entered...");
                }
                catch (error) {
                    this.logger.connect(`Failed to get pairing code: ${error instanceof Error ? error.message : String(error)}`);
                }
            });
        }
        const scheduleReconnect = (label, opts) => {
            if (this.reconnectTimer)
                return;
            const delay = opts?.backoff === false
                ? RECONNECT_BASE_DELAY_MS
                : Math.min(RECONNECT_MAX_DELAY_MS, RECONNECT_BASE_DELAY_MS * 2 ** tryConnect) + Math.floor(Math.random() * 1000);
            tryConnect++;
            this.logger.status(label, `Reconnecting in ${Math.round(delay / 1000)}s (attempt ${tryConnect})...`);
            this.reconnectTimer = setTimeout(async () => {
                this.reconnectTimer = null;
                try {
                    await this.connect();
                }
                catch (error) {
                    this.logger.warn(`Reconnect failed: ${error instanceof Error ? error.message : String(error)}`);
                    this.logger.warn(`Reconnect stack: ${(error && (error.stack || error.message)) || String(error)}`);
                    this.reconnectTimer = null;
                    if (tryConnect >= 3) {
                        this.logger.warn("Reconnect kept failing — restarting the process for a clean socket.");
                        setTimeout(() => process.exit(0), 300);
                        return;
                    }
                    scheduleReconnect("retry", { backoff: false });
                }
            }, delay);
        };
        Chisato.ev?.on("connection.update", async (connections) => {
            const { lastDisconnect, connection, qr } = connections;
            if (qr) {
                if (pairPending || process.env.PAIRING_NUMBER) {
                    this.logger.status("pairing", "Waiting for the pairing code to be typed on the phone (QR output suppressed on this build).");
                }
                else {
                    this.logger.status("connect", "QR Code received! Please scan the QR code below:");
                    qrcode.generate(qr, { small: true });
                }
            }
            if (connection === "connecting") {
                this.logger.info(`Registered ${commands.size} Commands — connecting...`);
            }
            else if (connection === "close") {
                this.readyAt = 0;
                const reason = new Boom(lastDisconnect?.error)?.output
                    ?.statusCode;
                this.logger.warn(`WhatsApp connection closed (${reason}): ${lastDisconnect?.error?.message || "Unknown error"}`);
                switch (reason) {
                    case DisconnectReason.restartRequired:
                        this.logger.status(`${reason}`, "Restart required after the pairing request — reconnecting in-process with the SAME stored session so the code stays valid.");
                        scheduleReconnect(`${reason}`, { backoff: false });
                        break;
                    case DisconnectReason.connectionReplaced:
                        this.logger.status(`${reason}`, "Connection Replaced! Another session is using this number. Auto-reconnect stopped to avoid a session conflict.");
                        break;
                    case DisconnectReason.loggedOut:
                        this.logger.status(`${reason}`, "Session Logged Out! Clearing session — re-login (QR/pairing) required.");
                        await clearState();
                        tryConnect = 0;
                        scheduleReconnect(`${reason}`, { backoff: false });
                        break;
                    case DisconnectReason.forbidden:
                        this.logger.status(`${reason}`, "FORBIDDEN (403): WhatsApp rejected the connection. Check account access on the phone.");
                        this.logger.status(`${reason}`, "Auto-reconnect stopped. Session preserved for diagnosis.");
                        break;
                    case DisconnectReason.unavailableService:
                        if (tryConnect < 5) {
                            scheduleReconnect(`${reason}`);
                        }
                        else {
                            this.logger.status(`${reason}`, "Service unavailable (503) after several attempts. Session preserved; auto-reconnect paused. Restart manually after checking the connection.");
                        }
                        break;
                    case DisconnectReason.multideviceMismatch:
                    case DisconnectReason.badSession:
                        if (tryConnect < 2) {
                            scheduleReconnect(`${reason}`);
                        }
                        else {
                            this.logger.status(`${reason}`, "Session could not reconnect. Auto-reconnect stopped; session preserved for diagnosis.");
                        }
                        break;
                    case DisconnectReason.connectionLost:
                    case DisconnectReason.connectionClosed:
                    case DisconnectReason.timedOut:
                        scheduleReconnect(`${reason}`);
                        break;
                    default:
                        {
                            if (tryConnect < 2) {
                                scheduleReconnect(`${reason || "Unknown"}`);
                            }
                            else {
                                this.logger.status(`${reason || "Unknown"}`, "Max retries reached. Auto-reconnect stopped; session preserved for diagnosis.");
                            }
                        }
                        break;
                }
            }
            else if (connection === "open") {
                tryConnect = 0;
                try { fs.unlinkSync(PAIR_FLAG); } catch (e) { }
                if (this.reconnectTimer) {
                    clearTimeout(this.reconnectTimer);
                    this.reconnectTimer = null;
                }
                this.readyAt = Date.now();
                const userName = this.user?.name || "WhatsApp BOT";
                const userId = this.user?.id?.split(":")[0] || "Unknown";
                cfonts.say("ChisatoBOT", this.config.cfonts);
                const dw = (s) => [...s].reduce((n, c) => {
                    const cp = c.codePointAt(0);
                    return n + (cp >= 0x1100 && (cp <= 0x9FFF || (cp >= 0xF900 && cp <= 0xFFEF) || (cp >= 0x20000 && cp <= 0x2FFFF)) ? 2 : 1);
                }, 0);
                const rows = [
                    ["Creator", "Tobz"],
                    ["Name", userName],
                    ["Number", userId],
                    ["Version", this.package.version],
                    ["WA Web", version.join(".")],
                    ["Latest", isLatest ? "YES" : "NO"],
                ];
                const KEY_W = Math.max(...rows.map(([k]) => k.length));
                const VAL_W = Math.max(...rows.map(([, v]) => dw(v)));
                const BOX_W = KEY_W + VAL_W + 5;
                console.log(clc.blackBright("┌" + "─".repeat(BOX_W) + "┐"));
                for (const [k, v] of rows) {
                    const pad = " ".repeat(VAL_W - dw(v));
                    console.log(clc.blackBright("│ ") +
                        clc.cyan(k.padEnd(KEY_W)) +
                        clc.blackBright(" : ") +
                        clc.whiteBright(v) + pad +
                        clc.blackBright(" │"));
                }
                console.log(clc.blackBright("└" + "─".repeat(BOX_W) + "┘"));
                this.logger.connect("Bot is ready to receive messages");
                const dashPort = process.env.DASHBOARD_PORT || "3000";
                this.logger.connect(`Dashboard server started on http://localhost:${dashPort}`);
                this.reset();
                if (this.config.settings.ownerNotifyOnline &&
                    this.config.ownerNumber.length !== 0 &&
                    this.user) {
                    const str = `「 *${userName}* 」\n\n` +
                        `• Name    : ${userName}` +
                        `• Number  : ${userId}\n` +
                        `• Version : ${this.package.version}\n` +
                        `• WA Web Version : ${version}\n` +
                        `• Latest  : ${isLatest ? "YES" : "NO"}\n`;
                    this.logger.connect("Sending Online Notification to Owner...");
                    for (let owner of this.config.ownerNumber) {
                        await this.sendText(owner + "@s.whatsapp.net", str);
                    }
                    this.logger.connect("Success Sending Online Notification to Owner!");
                }
            }
        });
        Chisato.ev?.on("creds.update", saveCreds);
        Chisato.ev?.on("messages.upsert", async ({ messages }) => {
            for (const message of messages) {
                if (!message?.key?.remoteJid)
                    continue;
                if (message.message?.protocolMessage?.type === 3 ||
                    message?.messageStubType) {
                    this.emit("group.update", message);
                }
                else if (message.message) {
                    this.emit("messages.upsert", message);
                }
            }
        });
        Chisato.ev?.on("call", async (calls) => {
            for (const call of calls) {
                this.emit("call", call);
            }
        });
        Chisato.ev?.on("messages.update", (updates) => {
            if (!updates?.length)
                return;
            for (let i = 0; i < updates.length; i++) {
                const u = updates[i];
                if (u?.update?.messageStubType !== 1)
                    continue;
                if (u.update.message != null)
                    continue;
                this.emit("messages.revoke", u);
            }
        });
        Chisato.ev?.on("group-participants.update", (update) => {
            this.logger.info(`[group-participants.update] received: ${update?.action} ${update?.id}`);
            this.emit("group-participants.update", update);
        });
        Chisato.ev?.on("groups.upsert", (groups) => {
            for (const g of groups) {
                if (g?.id)
                    MessageContextBuilder.setCachedGroupMeta(g.id, g);
            }
        });
        Chisato.ev?.on("groups.update", (updates) => {
            for (const u of updates) {
                if (!u?.id)
                    continue;
                const existing = MessageContextBuilder.getCachedGroupMeta(u.id);
                if (existing) {
                    MessageContextBuilder.setCachedGroupMeta(u.id, { ...existing, ...u });
                }
            }
        });
        for (const ev of [
            "messaging-history.set",
            "chats.upsert",
            "chats.update",
            "chats.phoneNumberShare",
            "chats.delete",
            "presence.update",
            "contacts.upsert",
            "contacts.update",
            "messages.delete",
            "messages.media-update",
            "messages.reaction",
            "message-receipt.update",
            "groups.upsert",
            "groups.update",
            "blocklist.set",
            "blocklist.update",
            "labels.edit",
            "labels.association",
        ])
            Chisato.ev?.removeAllListeners(ev);
        for (const key of Object.keys(Chisato)) {
            if (key === "logger") {
                delete Chisato[key];
                continue;
            }
            // Never let the socket's own lifecycle methods shadow ours: copying
            // `connect` here made this.connect() call the (already destroyed)
            // socket's connect on the next reconnect, which throws
            // "The socket was destroyed".
            if (["connect", "end", "logout"].includes(key))
                continue;
            this[key] = Chisato[key];
            if (!["ev", "ws"].includes(key))
                delete Chisato[key];
        }
        const { TemplateBuilder } = await import(pathToFileURL(path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../interactive/TemplateBuilder.js")).href);
        this.TemplateBuilder = TemplateBuilder;
        const originalRelayMessage = this.relayMessage.bind(this);
        this.relayMessage = async (jid, message, opts) => {
            const hasInteractive = message?.viewOnceMessage?.message?.interactiveMessage;
            if (hasInteractive && (!opts || !opts.additionalNodes)) {
                const additionalNodes = [];
                additionalNodes.push({
                    tag: "biz",
                    attrs: {},
                    content: [
                        {
                            tag: "interactive",
                            attrs: { type: "native_flow", v: "1" },
                            content: [
                                {
                                    tag: "native_flow",
                                    attrs: { v: "9", name: "mixed" },
                                },
                            ],
                        },
                    ],
                });
                opts = { ...opts, additionalNodes };
            }
            return originalRelayMessage(jid, message, opts);
        };
    }
    readcommands() {
        const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), "../..", "commands");
        const readdir = fs.readdirSync(dir);
        readdir.forEach((dirName) => {
            const files = fs
                .readdirSync(`${dir}/${dirName}`)
                .filter((file) => file.endsWith(".js"));
            files.forEach(async (file) => {
                const filePath = `${dir}/${dirName}/${file}`;
                const fileUrl = pathToFileURL(filePath).href;
                let cmd = (await import(fileUrl)).default;
                commands.set(cmd.name, cmd);
                for (const alias of cmd.alias)
                    aliasIndex.set(alias.toLowerCase(), cmd);
                if (process.env.NODE_ENV !== "production") {
                    fs.watchFile(filePath, async () => {
                        this.logger.info(`Hot-reload: ${file} updated, reloading...`);
                        if (cmd?.alias)
                            for (const alias of cmd.alias)
                                aliasIndex.delete(alias.toLowerCase());
                        commands.delete(cmd.name);
                        cmd = (await import(`${fileUrl}?update=${Date.now()}`)).default;
                        commands.set(cmd.name, cmd);
                        for (const alias of cmd.alias)
                            aliasIndex.set(alias.toLowerCase(), cmd);
                    });
                }
            });
        });
    }
    reset() {
        Cron("0 0 0 * * *", { timezone: this.config.timezone }, async () => {
            await Database.user.updateMany({
                where: {
                    userId: {
                        contains: "@s.whatsapp.net",
                    },
                    role: {
                        in: ["free"],
                    },
                },
                data: {
                    limit: this.config.limit.command,
                },
            });
            this.logger.info("Cron: user limits have been reset");
        });
    }
}
