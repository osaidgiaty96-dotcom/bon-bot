import { BaseHTTPClient } from "./base-http-client.js";
import { CacheManager } from "./cache-manager.js";
export class BaseScraper extends BaseHTTPClient {
    constructor(config = {}) {
        super(config);
        this.requestTimes = [];
        this.scraperConfig = {
            ...this.config,
            enableCache: config.enableCache !== false,
            cacheTTL: config.cacheTTL || 5 * 60 * 1000,
            rateLimit: config.rateLimit || 60,
            name: config.name || this.constructor.name,
        };
        this.cache = new CacheManager({
            defaultTTL: this.scraperConfig.cacheTTL,
            enableLogging: this.scraperConfig.enableLogging,
        });
    }
    async withCache(key, fetchFn, ttl) {
        if (!this.scraperConfig.enableCache) {
            return fetchFn();
        }
        return this.cache.getOrSet(key, fetchFn, ttl);
    }
    async checkRateLimit() {
        const now = Date.now();
        const oneMinuteAgo = now - 60000;
        this.requestTimes = this.requestTimes.filter((time) => time > oneMinuteAgo);
        if (this.requestTimes.length >= this.scraperConfig.rateLimit) {
            const oldestRequest = this.requestTimes[0];
            const waitTime = 60000 - (now - oldestRequest);
            if (this.scraperConfig.enableLogging) {
                console.warn(`[${this.scraperConfig.name}] Rate limit reached, waiting ${waitTime}ms`);
            }
            await this.sleep(waitTime);
            return this.checkRateLimit();
        }
        this.requestTimes.push(now);
    }
    log(level, message) {
        if (!this.scraperConfig.enableLogging)
            return;
        const prefix = `[${this.scraperConfig.name}]`;
        switch (level) {
            case "info":
                console.log(`${prefix} ${message}`);
                break;
            case "warn":
                console.warn(`${prefix} ${message}`);
                break;
            case "error":
                console.error(`${prefix} ${message}`);
                break;
        }
    }
    handleError(error, context) {
        const message = error instanceof Error ? error.message : String(error);
        const fullMessage = `${context}: ${message}`;
        this.log("error", fullMessage);
        throw new Error(`[${this.scraperConfig.name}] ${fullMessage}`);
    }
    validateParams(params) {
        for (const [key, value] of Object.entries(params)) {
            if (value === undefined || value === null || value === "") {
                throw new Error(`[${this.scraperConfig.name}] Missing required parameter: ${key}`);
            }
        }
    }
    getCacheStats() {
        return this.cache.getStats();
    }
    clearCache() {
        this.cache.clear();
    }
    destroy() {
        this.cache.stopCleanup();
        this.clearCache();
    }
}
