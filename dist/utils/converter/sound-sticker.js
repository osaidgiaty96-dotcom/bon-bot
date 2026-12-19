import { readFile } from "node:fs/promises";
import { generateWAMessageFromContent, prepareWAMessageMedia, proto } from "baileys";
const soundStickerAudio = Symbol("soundStickerAudio");
const stickerField = 26;
const soundStickerField = 134;
let encoderInstalled = false;
function installSoundStickerEncoder() {
    if (encoderInstalled)
        return;
    const encode = proto.Message.encode;
    proto.Message.encode = (message, writer) => {
        const audio = message[soundStickerAudio];
        if (!audio || !message.stickerMessage)
            return encode(message, writer);
        const { stickerMessage, ...otherFields } = message;
        const output = encode(otherFields, writer);
        output.uint32((soundStickerField << 3) | 2).fork();
        output.uint32((1 << 3) | 2).fork();
        output.uint32((stickerField << 3) | 2).fork();
        proto.Message.StickerMessage.encode(stickerMessage, output);
        proto.Message.AudioMessage.encode(audio, output.uint32((26 << 3) | 2).fork()).ldelim();
        return output.ldelim().ldelim().ldelim();
    };
    encoderInstalled = true;
}
export async function sendSoundSticker(socket, jid, sticker, audio, quoted) {
    const { user, waUploadToServer: upload, relayMessage } = socket;
    if (!user?.id || !upload || !relayMessage)
        throw new Error("WhatsApp is not connected");
    let sidecar;
    const [visual, sound] = await Promise.all([
        prepareWAMessageMedia({ sticker, isAnimated: true, width: 512, height: 512 }, { upload }),
        prepareWAMessageMedia({ audio: audio.buffer, mimetype: "audio/ogg; codecs=opus", seconds: audio.seconds }, {
            upload: async (file, options) => {
                const encrypted = await readFile(file);
                if (encrypted.length > 64 * 1024 + 10)
                    throw new Error("Sticker audio exceeds one streaming chunk");
                sidecar = encrypted.subarray(-10);
                return upload(file, options);
            }
        })
    ]);
    if (!visual.stickerMessage || !sound.audioMessage || !sidecar)
        throw new Error("Unable to prepare sound sticker media");
    sound.audioMessage.streamingSidecar = sidecar;
    const message = generateWAMessageFromContent(jid, visual, { userJid: user.id, quoted });
    const content = message.message;
    content[soundStickerAudio] = sound.audioMessage;
    installSoundStickerEncoder();
    await relayMessage(jid, content, { messageId: message.key.id });
    return message;
}
