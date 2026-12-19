import { randomBytes } from "crypto";
import fs from "fs";
export class FileUtils {
    static getFileSize(filePath) {
        try {
            const stats = fs.statSync(filePath);
            const bytes = stats.size;
            if (bytes >= 1073741824) {
                return (bytes / 1073741824).toFixed(2) + " GB";
            }
            else if (bytes >= 1048576) {
                return (bytes / 1048576).toFixed(2) + " MB";
            }
            else if (bytes >= 1024) {
                return (bytes / 1024).toFixed(2) + " KB";
            }
            else if (bytes > 1) {
                return bytes + " bytes";
            }
            else if (bytes === 1) {
                return bytes + " byte";
            }
            else {
                return "0 bytes";
            }
        }
        catch (error) {
            throw new Error(`Failed to get file size: ${error instanceof Error ? error.message : String(error)}`);
        }
    }
    static getExtension(urlOrPath) {
        if (typeof urlOrPath !== "string")
            return "";
        const parts = urlOrPath.split("/");
        const filename = parts[parts.length - 1];
        const extension = filename.split(".").pop();
        return extension || "";
    }
    static randomFilename(extension) {
        const random = randomBytes(7).toString("hex").toUpperCase();
        return `${random}${extension.startsWith(".") ? extension : "." + extension}`;
    }
    static randomNumber(length) {
        if (length <= 0)
            return "";
        let result = "";
        for (let i = 0; i < length; i++) {
            result += Math.floor(Math.random() * 10);
        }
        return result;
    }
    static randomString(length) {
        const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
        let result = "";
        for (let i = 0; i < length; i++) {
            result += chars.charAt(Math.floor(Math.random() * chars.length));
        }
        return result;
    }
    static randomHex(bytes = 16) {
        return randomBytes(bytes).toString("hex");
    }
    static sleep(ms) {
        return new Promise((resolve) => setTimeout(resolve, ms));
    }
    static fileExists(filePath) {
        try {
            return fs.existsSync(filePath);
        }
        catch {
            return false;
        }
    }
    static ensureDir(dirPath) {
        if (!fs.existsSync(dirPath)) {
            fs.mkdirSync(dirPath, { recursive: true });
        }
    }
    static readJSON(filePath) {
        try {
            const content = fs.readFileSync(filePath, "utf-8");
            return JSON.parse(content);
        }
        catch {
            return null;
        }
    }
    static writeJSON(filePath, data, pretty = true) {
        try {
            const content = pretty
                ? JSON.stringify(data, null, 2)
                : JSON.stringify(data);
            fs.writeFileSync(filePath, content, "utf-8");
            return true;
        }
        catch {
            return false;
        }
    }
    static getMimeType(extension) {
        const ext = extension.toLowerCase().replace(".", "");
        const mimeTypes = {
            jpg: "image/jpeg",
            jpeg: "image/jpeg",
            png: "image/png",
            gif: "image/gif",
            webp: "image/webp",
            svg: "image/svg+xml",
            mp4: "video/mp4",
            webm: "video/webm",
            avi: "video/x-msvideo",
            mov: "video/quicktime",
            mp3: "audio/mpeg",
            wav: "audio/wav",
            ogg: "audio/ogg",
            pdf: "application/pdf",
            doc: "application/msword",
            docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            json: "application/json",
            xml: "application/xml",
            zip: "application/zip",
        };
        return mimeTypes[ext] || "application/octet-stream";
    }
}
export class ArrayUtils {
    static removeDuplicates(array) {
        return Array.from(new Set(array));
    }
    static shuffle(array) {
        const result = [...array];
        for (let i = result.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [result[i], result[j]] = [result[j], result[i]];
        }
        return result;
    }
    static random(array) {
        if (array.length === 0)
            return undefined;
        return array[Math.floor(Math.random() * array.length)];
    }
    static chunk(array, size) {
        const result = [];
        for (let i = 0; i < array.length; i += size) {
            result.push(array.slice(i, i + size));
        }
        return result;
    }
    static groupBy(array, key) {
        return array.reduce((result, item) => {
            const groupKey = String(item[key]);
            if (!result[groupKey]) {
                result[groupKey] = [];
            }
            result[groupKey].push(item);
            return result;
        }, {});
    }
    static uniqueBy(array, key) {
        const seen = new Set();
        return array.filter((item) => {
            const value = item[key];
            if (seen.has(value)) {
                return false;
            }
            seen.add(value);
            return true;
        });
    }
}
