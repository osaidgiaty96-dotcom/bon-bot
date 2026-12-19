import Axios from "axios";
export class BaseHTTPClient {
    constructor(config = {}) {
        this.config = {
            baseURL: config.baseURL || "",
            timeout: config.timeout || 10000,
            maxRetries: config.maxRetries || 3,
            retryDelay: config.retryDelay || 1000,
            headers: config.headers || {},
            enableLogging: config.enableLogging || false,
        };
        this.client = Axios.create({
            baseURL: this.config.baseURL,
            timeout: this.config.timeout,
            headers: {
                "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
                DNT: "1",
                "Upgrade-Insecure-Request": "1",
                ...this.config.headers,
            },
        });
    }
    async get(url, config) {
        return this.executeWithRetry(() => this.client.get(url, config));
    }
    async post(url, data, config) {
        return this.executeWithRetry(() => this.client.post(url, data, config));
    }
    async getBuffer(url, config) {
        try {
            const response = await this.get(url, {
                ...config,
                responseType: "arraybuffer",
            });
            return Buffer.from(response.data);
        }
        catch (error) {
            throw new Error(`Failed to fetch buffer from ${url}: ${error instanceof Error ? error.message : String(error)}`);
        }
    }
    async executeWithRetry(requestFn, attempt = 1) {
        try {
            if (this.config.enableLogging) {
                console.log(`[HTTP] Attempt ${attempt}/${this.config.maxRetries}`);
            }
            const result = await requestFn();
            if (this.config.enableLogging) {
                console.log(`[HTTP] Request successful on attempt ${attempt}`);
            }
            return result;
        }
        catch (error) {
            if (attempt >= this.config.maxRetries) {
                if (this.config.enableLogging) {
                    console.error(`[HTTP] Request failed after ${this.config.maxRetries} attempts`);
                }
                throw error;
            }
            if (this.config.enableLogging) {
                console.warn(`[HTTP] Attempt ${attempt} failed, retrying in ${this.config.retryDelay}ms...`);
            }
            await this.sleep(this.config.retryDelay * attempt);
            return this.executeWithRetry(requestFn, attempt + 1);
        }
    }
    sleep(ms) {
        return new Promise((resolve) => setTimeout(resolve, ms));
    }
    isValidURL(url) {
        try {
            const urlObj = new URL(url);
            return urlObj.protocol === "http:" || urlObj.protocol === "https:";
        }
        catch {
            return false;
        }
    }
    getFileExtension(url) {
        const parts = url.split("/");
        const filename = parts[parts.length - 1];
        const extension = filename.split(".").pop();
        return extension || "";
    }
}
