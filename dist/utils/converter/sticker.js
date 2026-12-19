import fs from "fs";
import path from "path";
import { createCanvas, loadImage } from "@napi-rs/canvas";
import Wrap from "canvas-text-wrapper";
import { exec, execFile } from "child_process";
import { createHash } from "crypto";
import { promisify } from "util";
import sharp from "sharp";
import webpmux from "node-webpmux";
import Axios from "axios";
import twemojiParser from "twemoji-parser";
const { parse: parseEmoji } = twemojiParser;
const { CanvasTextWrapper } = Wrap;
const execAsync = promisify(exec);
const execFileAsync = promisify(execFile);
export class StickerGenerator {
    static async drawTextWithEmoji(ctx, text, x, y, maxWidth) {
        const parsedEmoji = parseEmoji(text);
        if (parsedEmoji.length === 0) {
            ctx.fillText(text, x, y, maxWidth);
            return;
        }
        let currentX = x;
        let lastIndex = 0;
        const fontSize = parseInt(ctx.font.match(/\d+/)?.[0] || "16");
        const emojiSize = fontSize;
        for (const emoji of parsedEmoji) {
            if (emoji.indices[0] > lastIndex) {
                const textBefore = text.substring(lastIndex, emoji.indices[0]);
                ctx.fillText(textBefore, currentX, y);
                currentX += ctx.measureText(textBefore).width;
            }
            try {
                const emojiUrl = emoji.url;
                const response = await Axios.get(emojiUrl, { responseType: "arraybuffer" });
                const emojiImage = await loadImage(Buffer.from(response.data));
                let emojiY = y;
                if (ctx.textBaseline === "top") {
                    emojiY = y;
                }
                else if (ctx.textBaseline === "middle") {
                    emojiY = y - emojiSize / 2;
                }
                else if (ctx.textBaseline === "bottom") {
                    emojiY = y - emojiSize;
                }
                else {
                    emojiY = y - emojiSize * 0.85;
                }
                ctx.drawImage(emojiImage, currentX, emojiY, emojiSize, emojiSize);
                currentX += emojiSize;
            }
            catch (error) {
                const emojiText = emoji.text;
                ctx.fillText(emojiText, currentX, y);
                currentX += ctx.measureText(emojiText).width;
            }
            lastIndex = emoji.indices[1];
        }
        if (lastIndex < text.length) {
            const textAfter = text.substring(lastIndex);
            ctx.fillText(textAfter, currentX, y);
        }
    }
    static async generateAnimatedText(text) {
        text = text.trim();
        const colors = this.loadColorsPalette();
        const bufferContainer = [];
        const width = 500;
        const height = 500;
        for (let i = 0; i < colors.length; i++) {
            const canvas = createCanvas(width, height);
            const ctx = canvas.getContext("2d");
            const color = colors[i].startsWith("#") ? colors[i] : `#${colors[i]}`;
            ctx.clearRect(0, 0, canvas.width, canvas.height);
            ctx.fillStyle = color;
            ctx.shadowOffsetX = 1;
            ctx.shadowOffsetY = 1;
            ctx.shadowColor = color;
            ctx.shadowBlur = 2;
            const baseFontSize = 82;
            const fontSize = Math.min(baseFontSize, Math.floor(width / (text.length * 0.5)));
            ctx.font = `bold ${fontSize}px Arial, sans-serif`;
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            await this.drawTextWithEmoji(ctx, text, width / 2, height / 2);
            const buffer = await canvas.encode("webp");
            const saved = this.saveImages(buffer, i);
            bufferContainer.push(saved);
        }
        return await this.createSequence(bufferContainer);
    }
    static async generateTextSticker(text) {
        const width = 512;
        const height = 512;
        const canvas = createCanvas(width, height);
        const ctx = canvas.getContext("2d");
        ctx.clearRect(0, 0, width, height);
        const baseFontSize = 100;
        const fontSize = Math.min(baseFontSize, Math.floor(width / (text.length * 0.5)));
        ctx.fillStyle = "#ffffff";
        ctx.strokeStyle = "#000000";
        ctx.lineWidth = Math.floor(fontSize / 20);
        ctx.font = `bold ${fontSize}px Arial, sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        const textX = width / 2;
        const textY = height / 2;
        ctx.strokeText(text.replace(/[\p{Emoji}]/gu, ''), textX, textY);
        await this.drawTextWithEmoji(ctx, text, textX, textY);
        return await canvas.encode("png");
    }
    static async generateMeme(imageBuffer, topText, bottomText) {
        const image = await loadImage(imageBuffer);
        const canvas = createCanvas(image.width, image.height);
        const ctx = canvas.getContext("2d");
        ctx.drawImage(image, 0, 0);
        const fontSize = Math.floor(image.width / 10);
        ctx.font = `bold ${fontSize}px Impact, Arial`;
        ctx.fillStyle = "white";
        ctx.strokeStyle = "black";
        ctx.lineWidth = Math.floor(fontSize / 15);
        ctx.textAlign = "center";
        ctx.textBaseline = "top";
        const wrapText = (text, maxWidth) => {
            const words = text.split(" ");
            const lines = [];
            let currentLine = words[0];
            for (let i = 1; i < words.length; i++) {
                const word = words[i];
                const width = ctx.measureText(currentLine + " " + word).width;
                if (width < maxWidth) {
                    currentLine += " " + word;
                }
                else {
                    lines.push(currentLine);
                    currentLine = word;
                }
            }
            lines.push(currentLine);
            return lines;
        };
        if (topText) {
            const topLines = wrapText(topText.toUpperCase(), image.width - 20);
            const topY = 10;
            topLines.forEach((line, index) => {
                const y = topY + index * fontSize;
                ctx.strokeText(line, image.width / 2, y);
                ctx.fillText(line, image.width / 2, y);
            });
        }
        if (bottomText) {
            const bottomLines = wrapText(bottomText.toUpperCase(), image.width - 20);
            const bottomY = image.height - (bottomLines.length * fontSize) - 10;
            bottomLines.forEach((line, index) => {
                const y = bottomY + index * fontSize;
                ctx.strokeText(line, image.width / 2, y);
                ctx.fillText(line, image.width / 2, y);
            });
        }
        return await canvas.encode("png");
    }
    static async createSticker(buffer, options = {}) {
        const { type = "default", pack = "ChisatoBOT", author = "TobyG74", quality = 80, isVideo: forceVideo } = options;
        const tempDir = path.join(process.cwd(), "temp");
        if (!fs.existsSync(tempDir)) {
            fs.mkdirSync(tempDir, { recursive: true });
        }
        try {
            let isVideo = forceVideo || false;
            if (!forceVideo) {
                const hex = buffer.toString("hex", 0, 12);
                isVideo =
                    hex.startsWith("66747970") ||
                        hex.startsWith("000000") && hex.includes("667479706d7034") ||
                        hex.startsWith("1a45dfa3") ||
                        hex.startsWith("52494646") && buffer.toString("hex", 8, 12) === "57415649";
            }
            if (isVideo) {
                return (await this.createVideoSticker(buffer, type, quality, pack, author)).sticker;
            }
            const stickerBuffer = await this.imageToSticker(buffer, type, quality);
            return await this.addMetadata(stickerBuffer, pack, author);
        }
        catch (error) {
            throw new Error(`Failed to create sticker: ${error instanceof Error ? error.message : 'Unknown error'}`);
        }
    }
    static async imageToSticker(buffer, type, quality) {
        let image = sharp(buffer);
        const metadata = await image.metadata();
        if (type === "circle" || type === "rounded") {
            const size = 512;
            const circle = Buffer.from(`<svg width="${size}" height="${size}">
                    <circle cx="${size / 2}" cy="${size / 2}" r="${size / 2}" fill="white"/>
                </svg>`);
            image = image
                .resize(size, size, { fit: "cover" })
                .composite([
                {
                    input: circle,
                    blend: "dest-in"
                }
            ]);
        }
        else if (type === "full") {
            image = image.resize(512, 512, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } });
        }
        else {
            const size = Math.min(metadata.width || 512, metadata.height || 512);
            image = image.resize(512, 512, { fit: "cover" });
        }
        return await image
            .webp({ quality })
            .toBuffer();
    }
    static async createVideoSticker(buffer, type, quality, pack, author, withAudio = false) {
        const tempRoot = path.join(process.cwd(), "temp");
        fs.mkdirSync(tempRoot, { recursive: true });
        const tempDir = fs.mkdtempSync(path.join(tempRoot, "video-sticker-"));
        const tempInput = path.join(tempDir, "input.mp4");
        const tempOutput = path.join(tempDir, "output.webp");
        try {
            fs.writeFileSync(tempInput, buffer);
            const { stdout } = await execFileAsync("ffprobe", [
                "-v", "error", "-select_streams", "a:0",
                "-show_entries", "format=duration:stream=index", "-of", "json", tempInput
            ]);
            const { format, streams } = JSON.parse(stdout);
            const duration = Number(format?.duration);
            if (!Number.isFinite(duration) || duration <= 0) {
                throw new Error("Unable to determine video duration");
            }
            if (duration > 10) {
                throw new Error(`Video duration (${duration.toFixed(2)}s) exceeds maximum 10 seconds`);
            }
            let audio;
            let soundHash;
            if (withAudio && streams?.length) {
                const audioPath = path.join(tempDir, "sound.ogg");
                await execFileAsync("ffmpeg", [
                    "-hide_banner", "-loglevel", "error", "-nostdin", "-i", tempInput,
                    "-map", "0:a:0", "-t", "5", "-map_metadata", "-1",
                    "-c:a", "libopus", "-ar", "48000", "-ac", "1", "-b:a", "32k", "-vbr", "off", audioPath
                ]);
                const { stdout: audioDuration } = await execFileAsync("ffprobe", [
                    "-v", "error", "-show_entries", "format=duration",
                    "-of", "default=noprint_wrappers=1:nokey=1", audioPath
                ]);
                const seconds = Number(audioDuration.trim());
                if (!Number.isFinite(seconds) || seconds <= 0)
                    throw new Error("Unable to determine sticker audio duration");
                audio = { buffer: fs.readFileSync(audioPath), seconds: Math.ceil(Math.min(seconds, 5)) };
                soundHash = createHash("sha256").update(audio.buffer).digest("base64");
            }
            let filter = "crop=min(iw\\,ih):min(iw\\,ih),scale=512:512";
            if (type === "circle" || type === "rounded") {
                filter += ",format=rgba,geq=r='r(X,Y)':g='g(X,Y)':b='b(X,Y)':a='if(lte(pow(X-W/2,2)+pow(Y-H/2,2),pow(W/2,2)),255,0)'";
            }
            else if (type === "full") {
                filter = "scale=512:512:force_original_aspect_ratio=decrease,format=rgba,pad=512:512:(ow-iw)/2:(oh-ih)/2:color=0x00000000";
            }
            const profiles = [[15, quality], [12, Math.min(quality, 40)], [10, Math.min(quality, 30)],
                [8, Math.min(quality, 20)], [6, Math.min(quality, 10)]];
            for (const [fps, frameQuality] of profiles) {
                await execFileAsync("ffmpeg", [
                    "-hide_banner", "-loglevel", "error", "-nostdin", "-y", "-i", tempInput,
                    "-t", "9.8", "-map", "0:v:0", "-vf", `fps=${fps},${filter}`,
                    "-frames:v", String(Math.floor(9.8 * fps)),
                    "-c:v", "libwebp_anim", "-lossless", "0", "-q:v", String(frameQuality),
                    "-compression_level", "6", "-loop", "0", "-an", tempOutput
                ]);
                const result = await this.addMetadata(fs.readFileSync(tempOutput), pack, author, soundHash);
                const image = new webpmux.Image();
                await image.load(result);
                if (!image.hasAnim || image.frames.length < 2) {
                    throw new Error("Video did not produce an animated sticker; try a longer video with movement");
                }
                const animationDuration = image.frames.reduce((total, frame) => total + frame.delay, 0);
                if (animationDuration >= 10000) {
                    throw new Error("Animated sticker duration must be below 10 seconds");
                }
                if (result.length + (audio?.buffer.length ?? 0) < 1000000)
                    return { sticker: result, audio };
            }
            throw new Error("Animated sticker is still above 1 MB after compression; try a shorter video");
        }
        finally {
            fs.rmSync(tempDir, { recursive: true, force: true });
        }
    }
    static async addMetadata(buffer, pack, author, soundHash) {
        try {
            const data = {};
            data['sticker-pack-id'] = 'com.chisatobot.sticker';
            data['sticker-pack-name'] = pack || 'ChisatoBOT';
            data['sticker-pack-publisher'] = author || 'TobyG74';
            if (soundHash)
                data['sound-sha256'] = soundHash;
            const exif = Buffer.concat([
                Buffer.from([
                    0x49, 0x49, 0x2a, 0x00, 0x08, 0x00, 0x00, 0x00, 0x01, 0x00, 0x41, 0x57, 0x07, 0x00, 0x00, 0x00, 0x00, 0x00, 0x16, 0x00,
                    0x00, 0x00
                ]),
                Buffer.from(JSON.stringify(data), 'utf-8')
            ]);
            exif.writeUIntLE(Buffer.from(JSON.stringify(data), 'utf-8').length, 14, 4);
            const img = new webpmux.Image();
            await img.load(buffer);
            img.exif = exif;
            const result = await img.save(null);
            if (img.hasAnim && img.hasAlpha)
                result[20] |= 0x10;
            return result;
        }
        catch (error) {
            if (soundHash)
                throw error;
            console.error('Failed to add metadata:', error);
            return buffer;
        }
    }
    static saveImages(buffer, sequence) {
        const tempDir = path.join(process.cwd(), "temp");
        if (!fs.existsSync(tempDir)) {
            fs.mkdirSync(tempDir, { recursive: true });
        }
        const fileName = path.join(tempDir, `animated_images-${sequence}.webp`);
        fs.writeFileSync(fileName, buffer);
        return fileName;
    }
    static async createSequence(images) {
        const pathResults = path.join(process.cwd(), "temp", `animated_images-${Date.now()}`);
        return new Promise((resolve, reject) => {
            exec(`img2webp -loop 0 ${images.map((v) => `"${v}"`).join(" ")} -o "${pathResults}.webp"`, (err) => {
                if (err) {
                    console.error("Failed to convert to animated webp:", err);
                    reject(err);
                    return;
                }
                const buffer = fs.readFileSync(`${pathResults}.webp`);
                fs.unlinkSync(`${pathResults}.webp`);
                for (const imgPath of images) {
                    fs.unlinkSync(imgPath);
                }
                resolve(buffer);
            });
        });
    }
    static loadColorsPalette() {
        const defaultColors = [
            ["047af6", "7401df", "202532", "32fa00", "ff00d5"],
            ["4db1c3", "046084", "35b07e", "f0a7aa", "e74758"],
            ["ffffff", "f7a9ef", "f881ec", "f751e6", "c400b0"],
            ["ffaf39", "ee7e1b", "ef421b", "cf214b", "bf1679"],
            ["86ff5d", "34e361", "14d285", "0ebb9b", "0c9ea9"],
            ["e0f4ff", "cbecff", "afe2ff", "afd5ff", "afc8ff"],
            ["d2dbde", "8debff", "84b7ff", "b8b8b8", "08e1ff"],
            ["ffef2b", "2f4af4", "ee1c62", "33ee87", "6cfcff"],
            ["6500ff", "ffe04e", "8b00ff", "bd93ed", "7400ff"]
        ];
        return defaultColors[Math.floor(Math.random() * defaultColors.length)];
    }
    static truncateToFit(ctx, text, maxPixelWidth) {
        if (ctx.measureText(text).width <= maxPixelWidth)
            return text;
        let truncated = text;
        while (truncated.length > 0 && ctx.measureText(truncated + "…").width > maxPixelWidth) {
            truncated = truncated.slice(0, -1);
        }
        return truncated + "…";
    }
    static async generateBubbleChatSticker(profilePicUrl, senderName, message) {
        const canvasSize = 512;
        const canvas = createCanvas(canvasSize, canvasSize);
        const ctx = canvas.getContext("2d");
        ctx.clearRect(0, 0, canvasSize, canvasSize);
        const messageLength = message.length;
        let scaleFactor = 1.0;
        if (messageLength <= 20) {
            scaleFactor = 1.8;
        }
        else if (messageLength <= 50) {
            scaleFactor = 1.5;
        }
        else if (messageLength <= 100) {
            scaleFactor = 1.2;
        }
        else if (messageLength <= 200) {
            scaleFactor = 1.0;
        }
        else if (messageLength <= 300) {
            scaleFactor = 0.85;
        }
        else {
            scaleFactor = 0.7;
        }
        const avatarSize = Math.floor(50 * scaleFactor);
        const avatarX = Math.floor(20 * scaleFactor);
        const avatarY = Math.floor(50 * scaleFactor);
        const padding = Math.floor(20 * scaleFactor);
        const lineHeight = Math.floor(24 * scaleFactor);
        const maxBubbleWidth = canvasSize - avatarX - avatarSize - Math.floor(40 * scaleFactor);
        const nameFontSize = Math.floor(16 * scaleFactor);
        const messageFontSize = Math.floor(14 * scaleFactor);
        ctx.font = `bold ${nameFontSize}px Arial, sans-serif`;
        const nameWidth = ctx.measureText(senderName).width;
        ctx.font = `${messageFontSize}px Arial, sans-serif`;
        const wrappedText = this.wrapText(ctx, message, maxBubbleWidth - (padding * 2));
        let maxTextWidth = nameWidth;
        for (const line of wrappedText) {
            const lineWidth = ctx.measureText(line).width;
            if (lineWidth > maxTextWidth) {
                maxTextWidth = lineWidth;
            }
        }
        const bubbleWidth = Math.min(maxTextWidth + (padding * 2), maxBubbleWidth);
        const bubbleHeight = Math.floor(40 * scaleFactor) + (wrappedText.length * lineHeight) + padding;
        const bubbleX = avatarX + avatarSize + Math.floor(15 * scaleFactor);
        const bubbleY = avatarY - Math.floor(15 * scaleFactor);
        ctx.fillStyle = "#DCF8C6";
        ctx.strokeStyle = "#B5E3A0";
        ctx.lineWidth = Math.max(1, Math.floor(2 * scaleFactor));
        const radius = Math.floor(10 * scaleFactor);
        ctx.beginPath();
        ctx.moveTo(bubbleX + radius, bubbleY);
        ctx.lineTo(bubbleX + bubbleWidth - radius, bubbleY);
        ctx.quadraticCurveTo(bubbleX + bubbleWidth, bubbleY, bubbleX + bubbleWidth, bubbleY + radius);
        ctx.lineTo(bubbleX + bubbleWidth, bubbleY + bubbleHeight - radius);
        ctx.quadraticCurveTo(bubbleX + bubbleWidth, bubbleY + bubbleHeight, bubbleX + bubbleWidth - radius, bubbleY + bubbleHeight);
        ctx.lineTo(bubbleX + radius, bubbleY + bubbleHeight);
        ctx.quadraticCurveTo(bubbleX, bubbleY + bubbleHeight, bubbleX, bubbleY + bubbleHeight - radius);
        ctx.lineTo(bubbleX, bubbleY + radius);
        ctx.quadraticCurveTo(bubbleX, bubbleY, bubbleX + radius, bubbleY);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        const tailSize = Math.floor(10 * scaleFactor);
        ctx.beginPath();
        ctx.moveTo(bubbleX, bubbleY + Math.floor(20 * scaleFactor));
        ctx.lineTo(bubbleX - tailSize, bubbleY + Math.floor(15 * scaleFactor));
        ctx.lineTo(bubbleX, bubbleY + Math.floor(30 * scaleFactor));
        ctx.closePath();
        ctx.fillStyle = "#DCF8C6";
        ctx.fill();
        ctx.strokeStyle = "#B5E3A0";
        ctx.stroke();
        ctx.fillStyle = "#075E54";
        ctx.font = `bold ${nameFontSize}px Arial, sans-serif`;
        ctx.textAlign = "left";
        ctx.textBaseline = "top";
        const nameMaxWidth = bubbleWidth - (padding * 2);
        const displayName = this.truncateToFit(ctx, senderName, nameMaxWidth);
        await this.drawTextWithEmoji(ctx, displayName, bubbleX + padding, bubbleY + Math.floor(15 * scaleFactor));
        ctx.fillStyle = "#000000";
        ctx.font = `${messageFontSize}px Arial, sans-serif`;
        ctx.textAlign = "left";
        ctx.textBaseline = "top";
        let textY = bubbleY + Math.floor(40 * scaleFactor);
        for (const line of wrappedText) {
            await this.drawTextWithEmoji(ctx, line, bubbleX + padding, textY);
            textY += lineHeight;
        }
        try {
            let avatarBuffer;
            if (Buffer.isBuffer(profilePicUrl)) {
                avatarBuffer = profilePicUrl;
            }
            else {
                const response = await Axios.get(profilePicUrl, { responseType: "arraybuffer", timeout: 5000 });
                avatarBuffer = Buffer.from(response.data);
            }
            const avatarImage = await loadImage(avatarBuffer);
            ctx.save();
            ctx.beginPath();
            ctx.arc(avatarX + avatarSize / 2, avatarY + avatarSize / 2, avatarSize / 2, 0, Math.PI * 2);
            ctx.closePath();
            ctx.clip();
            ctx.drawImage(avatarImage, avatarX, avatarY, avatarSize, avatarSize);
            ctx.restore();
            ctx.strokeStyle = "#075E54";
            ctx.lineWidth = Math.max(2, Math.floor(3 * scaleFactor));
            ctx.beginPath();
            ctx.arc(avatarX + avatarSize / 2, avatarY + avatarSize / 2, avatarSize / 2, 0, Math.PI * 2);
            ctx.stroke();
        }
        catch (error) {
            ctx.fillStyle = "#075E54";
            ctx.beginPath();
            ctx.arc(avatarX + avatarSize / 2, avatarY + avatarSize / 2, avatarSize / 2, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = "#FFFFFF";
            ctx.font = `bold ${Math.floor(30 * scaleFactor)}px Arial`;
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillText("👤", avatarX + avatarSize / 2, avatarY + avatarSize / 2);
        }
        return await canvas.encode("png");
    }
    static wrapText(ctx, text, maxWidth) {
        const lines = [];
        const paragraphs = text.split('\n');
        for (const paragraph of paragraphs) {
            if (!paragraph.trim()) {
                lines.push('');
                continue;
            }
            const words = paragraph.split(' ');
            let currentLine = '';
            for (let i = 0; i < words.length; i++) {
                const word = words[i];
                const testLine = currentLine ? currentLine + ' ' + word : word;
                const metrics = ctx.measureText(testLine);
                if (metrics.width > maxWidth && currentLine) {
                    lines.push(currentLine);
                    currentLine = word;
                }
                else {
                    currentLine = testLine;
                }
            }
            if (currentLine) {
                lines.push(currentLine);
            }
        }
        if (lines.length > 20) {
            return [...lines.slice(0, 19), '...'];
        }
        return lines;
    }
    static async emojiMix(emoji1, emoji2) {
        try {
            const response = await Axios.get(`https://tenor.googleapis.com/v2/featured?key=AIzaSyAyimkuYQYF_FXVALexPuGQctUWRURdCYQ&contentfilter=high&media_filter=png_transparent&component=proactive&collection=emoji_kitchen_v5&q=${encodeURIComponent(emoji1)}_${encodeURIComponent(emoji2)}`);
            if (response.data.results.length === 0) {
                return {
                    error: true,
                    message: `${emoji1} and ${emoji2} cannot be combined! Try different emojis...`,
                };
            }
            return { url: response.data.results[0].url };
        }
        catch (error) {
            throw new Error(`Failed to mix emojis: ${error instanceof Error ? error.message : 'Unknown error'}`);
        }
    }
}
